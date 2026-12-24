import { ForbiddenException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { RoleGlobal } from '@prisma/client';
import * as z from 'zod/v4';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator';

interface Membership {
  id: string;
  organisationId: string;
  roleGlobal: RoleGlobal;
  organisation: { nom: string };
}
import { BureauxService } from '../bureaux/bureaux.service';
import { OrganizerService } from '../organizer/organizer.service';
import { PrismaService } from '../prisma/prisma.service';
import { TachesService } from '../taches/taches.service';
import { ClaudeOAuthService, type McpPrincipal } from './claude-oauth.service';

// Limite par connexion : large pour un usage humain via Claude, assez basse pour
// couper une boucle qui s'emballe. En mémoire : suffit tant que l'API tourne sur une
// seule instance Railway.
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60 * 1000;

const PRIORITY = z
  .enum(['BASSE', 'NORMALE', 'HAUTE', 'URGENTE'])
  .describe('BASSE = low, NORMALE = normal, HAUTE = high, URGENTE = urgent');

type Task = Record<string, unknown> & {
  id: string;
  titre: string;
  statut?: string;
  priorite?: string;
  dateEcheance?: Date | null;
  assigneA?: { id: string; nom: string } | null;
  projet?: { nom?: string; bureau?: { id: string; nom: string } | null } | null;
  viaClaude?: boolean;
};

/** Forme compacte d'une tâche, pour ne pas noyer Claude sous les champs internes. */
function compactTask(t: Task) {
  return {
    id: t.id,
    title: t.titre,
    status: t.statut,
    priority: t.priorite,
    due: t.dateEcheance ?? null,
    assignee: t.assigneA ? { id: t.assigneA.id, name: t.assigneA.nom } : null,
    space: t.projet?.bureau ? { id: t.projet.bureau.id, name: t.projet.bureau.nom } : undefined,
    description: typeof t.description === 'string' && t.description ? t.description : undefined,
  };
}

function ok(data: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 1) }] };
}

@Injectable()
export class McpToolsService {
  private readonly calls = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly taches: TachesService,
    private readonly bureaux: BureauxService,
    private readonly organizer: OrganizerService,
    private readonly oauth: ClaudeOAuthService,
  ) {}

  private checkRateLimit(connectionId: string) {
    const now = Date.now();
    const recent = (this.calls.get(connectionId) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
    if (recent.length >= RATE_LIMIT) {
      throw new HttpException('Too many requests from Claude. Wait a minute and try again.', 429);
    }
    recent.push(now);
    this.calls.set(connectionId, recent);
  }

  private async isSpaceManager(spaceId: string, user: AuthenticatedUser) {
    if (user.roleGlobal === RoleGlobal.ADMIN) return true;
    if (user.roleGlobal !== RoleGlobal.MANAGER) return false;
    const m = await this.prisma.userBureau.findUnique({
      where: { userId_bureauId: { userId: user.userId, bureauId: spaceId } },
    });
    return !!m;
  }

  /** Construit un serveur MCP propre à la requête, lié à l'utilisateur du jeton. */
  build(principal: McpPrincipal): McpServer {
    const { user, connectionId } = principal;

    // Une connexion couvre TOUTES les organisations du compte : chaque outil retrouve
    // l'adhésion (et donc le rôle) de l'organisation du Space ou de la tâche visée.
    let membershipsCache: Membership[] | null = null;
    const memberships = async () =>
      (membershipsCache ??= await this.prisma.user.findMany({
        where: { accountId: user.accountId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          organisationId: true,
          roleGlobal: true,
          organisation: { select: { nom: true } },
        },
      }));
    const asUser = (m: Membership): AuthenticatedUser => ({
      userId: m.id,
      accountId: user.accountId,
      organisationId: m.organisationId,
      roleGlobal: m.roleGlobal,
      restricted: user.restricted,
    });
    const forOrg = async (organisationId?: string) => {
      if (!organisationId) return user;
      const m = (await memberships()).find((x) => x.organisationId === organisationId);
      if (!m) throw new NotFoundException('Organisation not found');
      return asUser(m);
    };
    const forSpace = async (spaceId: string) => {
      const b = await this.prisma.bureau.findUnique({
        where: { id: spaceId },
        select: { organisationId: true },
      });
      const m = b && (await memberships()).find((x) => x.organisationId === b.organisationId);
      if (!m) throw new NotFoundException('Space not found');
      return asUser(m);
    };
    const forTask = async (taskId: string) => {
      const t = await this.prisma.tache.findUnique({
        where: { id: taskId },
        select: {
          projet: {
            select: { proprietaireId: true, bureau: { select: { organisationId: true } } },
          },
        },
      });
      const all = await memberships();
      const orgId = t?.projet.bureau?.organisationId;
      const m = !t
        ? undefined
        : orgId
          ? all.find((x) => x.organisationId === orgId)
          : all.find((x) => x.id === t.projet.proprietaireId);
      if (!m) throw new NotFoundException('Task not found');
      return asUser(m);
    };
    /** Exécute une lecture dans chaque organisation et fusionne les résultats. */
    const eachOrg = async <T>(fn: (u: AuthenticatedUser, organisation: string) => Promise<T[]>) =>
      (
        await Promise.all((await memberships()).map((m) => fn(asUser(m), m.organisation.nom)))
      ).flat();
    const server = new McpServer(
      { name: 'ooffix', version: '1.0.0' },
      {
        instructions:
          'OOffix is a team workspace. The user can belong to several organisations; each has Spaces (teams or projects) with members and tasks. ' +
          'Lists cover all organisations and tell which organisation each item belongs to. ' +
          'Call list_spaces first to get space ids, and list_space_members to get user ids before assigning. ' +
          'Task statuses: A_FAIRE (to do), ACCEPTEE (accepted), EN_COURS (in progress), DECLARE (declared done, waiting for review), VALIDE (approved), A_REVOIR (needs rework). ' +
          'Never invent ids: read them from a previous tool result.',
      },
    );

    const run = (
      tool: string,
      write: boolean,
      fn: () => Promise<{ data: unknown; summary?: string }>,
    ): Promise<CallToolResult> => {
      return (async () => {
        try {
          this.checkRateLimit(connectionId);
          if (write && user.restricted) {
            throw new ForbiddenException('This account is read-only.');
          }
          const { data, summary } = await fn();
          if (write) await this.oauth.logAction(connectionId, tool, true, summary);
          return ok(data);
        } catch (err) {
          const message =
            err instanceof HttpException ? err.message : 'Something went wrong on the OOffix side.';
          if (write) await this.oauth.logAction(connectionId, tool, false, undefined, message);
          return { isError: true, content: [{ type: 'text', text: message }] };
        }
      })();
    };

    const readOnly = { readOnlyHint: true, destructiveHint: false } as const;
    const writes = { readOnlyHint: false, destructiveHint: false } as const;

    // --- Lecture -----------------------------------------------------------------------

    server.registerTool(
      'list_organisations',
      {
        title: 'List organisations',
        description: 'List the OOffix organisations the user belongs to, with their role in each.',
        annotations: readOnly,
      },
      () =>
        run('list_organisations', false, async () => ({
          data: (await memberships()).map((m) => ({
            id: m.organisationId,
            name: m.organisation.nom,
            role: m.roleGlobal,
          })),
        })),
    );

    server.registerTool(
      'list_spaces',
      {
        title: 'List spaces',
        description:
          'List the spaces (teams or projects) the user belongs to, across all their organisations.',
        annotations: readOnly,
      },
      () =>
        run('list_spaces', false, async () => ({
          data: await eachOrg(async (u, organisation) =>
            (await this.bureaux.findAllForUser(u)).map((s) => ({
              id: s.id,
              name: s.nom,
              organisation,
              members: s._count.membres,
              tasks: s.tachesCount,
              alert: s.niveauAlerte !== 'AUCUNE' ? s.niveauAlerte : undefined,
            })),
          ),
        })),
    );

    server.registerTool(
      'list_space_members',
      {
        title: 'List space members',
        description: 'List the members of a space, with their user id (needed to assign a task).',
        inputSchema: { spaceId: z.string() },
        annotations: readOnly,
      },
      ({ spaceId }) =>
        run('list_space_members', false, async () => {
          const space = await this.bureaux.findOne(spaceId, await forSpace(spaceId));
          return {
            data: space.membres.map((m) => ({
              userId: m.user.id,
              name: m.user.nom,
              role: m.roleInterne ?? undefined,
            })),
          };
        }),
    );

    server.registerTool(
      'list_my_tasks',
      {
        title: 'List my tasks',
        description:
          'List the tasks assigned to the user, plus their personal tasks, across all their organisations.',
        inputSchema: {
          includeDone: z.boolean().optional().describe('Include approved tasks (default false)'),
        },
        annotations: readOnly,
      },
      ({ includeDone }) =>
        run('list_my_tasks', false, async () => {
          return {
            data: await eachOrg(async (u, organisation) =>
              ((await this.taches.mesTaches(u)) as unknown as Task[])
                .filter((t) => includeDone || t.statut !== 'VALIDE')
                .map((t) => ({ ...compactTask(t), organisation })),
            ),
          };
        }),
    );

    server.registerTool(
      'list_space_tasks',
      {
        title: 'List space tasks',
        description: 'List all tasks of a space.',
        inputSchema: {
          spaceId: z.string(),
          includeDone: z.boolean().optional().describe('Include approved tasks (default false)'),
        },
        annotations: readOnly,
      },
      ({ spaceId, includeDone }) =>
        run('list_space_tasks', false, async () => {
          const u = await forSpace(spaceId);
          const tasks = (await this.taches.listForBureau(spaceId, u)) as unknown as Task[];
          return {
            data: tasks.filter((t) => includeDone || t.statut !== 'VALIDE').map(compactTask),
          };
        }),
    );

    server.registerTool(
      'get_task',
      {
        title: 'Get task',
        description: 'Get the details of one task, including its active blockers.',
        inputSchema: { taskId: z.string() },
        annotations: readOnly,
      },
      ({ taskId }) =>
        run('get_task', false, async () => {
          const u = await forTask(taskId);
          const task = await this.prisma.tache.findFirst({
            where: {
              id: taskId,
              projet: {
                OR: [
                  { bureau: { organisationId: u.organisationId } },
                  { proprietaireId: u.userId },
                ],
              },
            },
            include: {
              assigneA: { select: { id: true, nom: true } },
              projet: { select: { nom: true, bureau: { select: { id: true, nom: true } } } },
              blocages: { where: { dateFin: null }, select: { type: true, cause: true } },
            },
          });
          if (!task) throw new NotFoundException('Task not found');
          return {
            data: {
              ...compactTask(task),
              estimatedMinutes: task.dureeEstimeeMinutes,
              blockers: task.blocages,
            },
          };
        }),
    );

    server.registerTool(
      'list_alerts',
      {
        title: 'List alerts',
        description:
          "Tasks that need attention: blocked, at risk, overdue, due soon or over their estimated time. Covers the user's tasks and the spaces they manage.",
        annotations: readOnly,
      },
      () =>
        run('list_alerts', false, async () => {
          const perOrg = await eachOrg(async (u, organisation) => [
            { organisation, alerts: await this.taches.alertes(u) },
          ]);
          return {
            data: {
              attention: perOrg.flatMap(({ organisation, alerts }) =>
                alerts.attention.map((t) => ({
                  ...compactTask(t as unknown as Task),
                  organisation,
                  reasons: t.raisons,
                })),
              ),
              okCount: perOrg.reduce((sum, o) => sum + o.alerts.okCount, 0),
              spacesOnAlert: perOrg.flatMap(({ organisation, alerts }) =>
                alerts.bureauxEnAlerte.map((b) => ({
                  id: b.id,
                  name: b.nom,
                  organisation,
                  level: b.niveauAlerte,
                })),
              ),
            },
          };
        }),
    );

    server.registerTool(
      'list_tasks_to_review',
      {
        title: 'List tasks to review',
        description:
          'For managers: spaces with tasks in progress or declared done and waiting for review.',
        annotations: readOnly,
      },
      () =>
        run('list_tasks_to_review', false, async () => ({
          data: await eachOrg(async (u, organisation) =>
            (await this.bureaux.getAValider(u)).map((b) => ({
              spaceId: b.id,
              space: b.nom,
              organisation,
              inProgress: b.enCours,
              waitingForReview: b.aValider,
            })),
          ),
        })),
    );

    // --- Création et modification -------------------------------------------------------

    server.registerTool(
      'create_task',
      {
        title: 'Create task',
        description:
          'Create a task. With spaceId it goes into that space (assigned to the user unless assigneeId is given; assigning someone else requires being a manager). Without spaceId it is a personal task (in organisationId if given, else the default organisation).',
        inputSchema: {
          title: z.string().min(2),
          description: z.string().optional(),
          spaceId: z.string().optional(),
          organisationId: z
            .string()
            .optional()
            .describe('Only for a personal task: organisation id from list_organisations'),
          assigneeId: z.string().optional().describe('User id from list_space_members'),
          priority: PRIORITY.optional(),
          due: z.string().optional().describe('ISO 8601 date or date-time'),
        },
        annotations: writes,
      },
      (input) =>
        run('create_task', true, async () => {
          const due = input.due ? new Date(input.due) : undefined;
          if (due && Number.isNaN(due.getTime())) throw new HttpException('Invalid due date', 400);

          const u = input.spaceId
            ? await forSpace(input.spaceId)
            : await forOrg(input.organisationId);
          let projetId: string;
          if (input.spaceId) {
            const space = await this.prisma.bureau.findFirst({
              where: { id: input.spaceId, organisationId: u.organisationId },
              select: {
                id: true,
                projets: { where: { estOrganizer: true }, select: { id: true }, take: 1 },
              },
            });
            if (!space) throw new NotFoundException('Space not found');
            // Les tâches d'un Space vivent dans son Organizer (créé avec le Space ; recréé
            // ici pour les Spaces très anciens qui n'en auraient pas).
            const projet =
              space.projets[0] ?? (await this.organizer.createDefaultForBureau(space.id));
            if (
              input.assigneeId &&
              input.assigneeId !== u.userId &&
              !(await this.isSpaceManager(input.spaceId, u))
            ) {
              throw new ForbiddenException(
                'Only a manager of this space can assign a task to someone else',
              );
            }
            projetId = projet.id;
          } else {
            const personal = await this.prisma.projet.findFirst({
              where: { proprietaireId: u.userId, estOrganizer: true },
              select: { id: true },
            });
            projetId = personal?.id ?? (await this.organizer.createPersonal(u.userId)).id;
          }

          const created = await this.organizer.createTache(projetId, u, {
            titre: input.title,
            description: input.description,
            priorite: input.priority,
            dateEcheance: due?.toISOString(),
          });
          // La création côté bureau ignore l'échéance : on la pose ensuite (le créateur
          // est l'assigné, donc autorisé à la modifier).
          if (input.spaceId && due) {
            await this.taches.modifier(created.id, u, { dateEcheance: due.toISOString() });
          }
          if (input.spaceId && input.assigneeId && input.assigneeId !== u.userId) {
            await this.taches.assigner(created.id, u, input.assigneeId, true);
          }
          const task = await this.prisma.tache.update({
            where: { id: created.id },
            data: { viaClaude: true },
            include: {
              assigneA: { select: { id: true, nom: true } },
              projet: { select: { nom: true, bureau: { select: { id: true, nom: true } } } },
            },
          });
          return {
            data: compactTask(task),
            summary: `Created "${input.title}"`,
          };
        }),
    );

    server.registerTool(
      'update_task',
      {
        title: 'Update task',
        description:
          "Change a task's title, description, priority or due date. Managers can change everything; the assignee can only change priority and due date.",
        inputSchema: {
          taskId: z.string(),
          title: z.string().min(2).optional(),
          description: z.string().optional(),
          priority: PRIORITY.optional(),
          due: z
            .string()
            .nullable()
            .optional()
            .describe('ISO 8601, or null to remove the due date'),
        },
        annotations: writes,
      },
      (input) =>
        run('update_task', true, async () => {
          const t = await this.taches.modifier(input.taskId, await forTask(input.taskId), {
            titre: input.title,
            description: input.description,
            priorite: input.priority,
            dateEcheance: input.due === undefined ? undefined : input.due,
          });
          return { data: compactTask(t), summary: `Updated "${t.titre}"` };
        }),
    );

    server.registerTool(
      'assign_task',
      {
        title: 'Assign task',
        description:
          'Assign a space task to a member (replaces the current assignee). Assigning someone else requires being a manager.',
        inputSchema: {
          taskId: z.string(),
          userId: z.string().describe('User id from list_space_members'),
        },
        annotations: writes,
      },
      ({ taskId, userId }) =>
        run('assign_task', true, async () => {
          const t = (await this.taches.assigner(
            taskId,
            await forTask(taskId),
            userId,
            true,
          )) as unknown as Task;
          return { data: compactTask(t), summary: `Assigned "${t.titre}"` };
        }),
    );

    // --- Avancement ----------------------------------------------------------------------

    const progress = (
      name: string,
      title: string,
      description: string,
      action: (taskId: string, u: AuthenticatedUser) => Promise<unknown>,
      verb: string,
    ) =>
      server.registerTool(
        name,
        { title, description, inputSchema: { taskId: z.string() }, annotations: writes },
        ({ taskId }) =>
          run(name, true, async () => {
            const t = (await action(taskId, await forTask(taskId))) as Task | undefined;
            const label = t?.titre ? `"${t.titre}"` : taskId;
            return { data: t?.id ? compactTask(t) : { ok: true }, summary: `${verb} ${label}` };
          }),
      );

    progress(
      'accept_task',
      'Accept task',
      'Accept a task assigned to the user.',
      (id, u) => this.taches.accepter(id, u),
      'Accepted',
    );
    progress(
      'start_task',
      'Start task',
      'Start working on a task (starts its timer).',
      (id, u) => this.taches.demarrer(id, u),
      'Started',
    );
    progress(
      'pause_task',
      'Pause task',
      'Pause a task in progress (stops its timer).',
      (id, u) => this.taches.pauser(id, u),
      'Paused',
    );
    progress(
      'resume_task',
      'Resume task',
      'Resume a paused task.',
      (id, u) => this.taches.reprendre(id, u),
      'Resumed',
    );

    server.registerTool(
      'declare_task_done',
      {
        title: 'Declare task done',
        description: "Declare a task as done. In a space it then waits for a manager's review.",
        inputSchema: { taskId: z.string(), comment: z.string().optional() },
        annotations: writes,
      },
      ({ taskId, comment }) =>
        run('declare_task_done', true, async () => {
          const t = (await this.taches.declarer(
            taskId,
            await forTask(taskId),
            comment,
          )) as unknown as Task;
          return { data: compactTask(t), summary: `Declared "${t.titre}" done` };
        }),
    );

    server.registerTool(
      'review_task',
      {
        title: 'Review task',
        description: 'For managers: approve a declared task, or send it back for rework.',
        inputSchema: {
          taskId: z.string(),
          decision: z.enum(['approve', 'rework']),
          comment: z.string().max(500).optional(),
        },
        annotations: writes,
      },
      ({ taskId, decision, comment }) =>
        run('review_task', true, async () => {
          const t = (await this.taches.valider(
            taskId,
            await forTask(taskId),
            decision === 'approve' ? 'ok' : 'litige',
            comment,
          )) as unknown as Task;
          return {
            data: compactTask(t),
            summary: `${decision === 'approve' ? 'Approved' : 'Sent back'} "${t.titre}"`,
          };
        }),
    );

    server.registerTool(
      'report_blocker',
      {
        title: 'Report blocker',
        description: 'Report what is blocking a task.',
        inputSchema: {
          taskId: z.string(),
          type: z
            .enum(['TACHE', 'PERSONNE', 'DECISION', 'CLIENT', 'RESSOURCE', 'EXTERNE'])
            .describe(
              'TACHE = another task, PERSONNE = a person, DECISION = a pending decision, CLIENT, RESSOURCE = a missing resource, EXTERNE = external',
            ),
          cause: z.string().min(3).describe('What is blocking, in one sentence'),
        },
        annotations: writes,
      },
      ({ taskId, type, cause }) =>
        run('report_blocker', true, async () => {
          await this.taches.creerBlocage(taskId, await forTask(taskId), { type: type, cause });
          return { data: { ok: true }, summary: `Blocker: ${cause}` };
        }),
    );

    return server;
  }
}

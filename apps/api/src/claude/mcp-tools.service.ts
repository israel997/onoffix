import { ForbiddenException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { RoleGlobal } from '@prisma/client';
import * as z from 'zod/v4';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator';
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
    const server = new McpServer(
      { name: 'ooffix', version: '1.0.0' },
      {
        instructions:
          'OOffix is a team workspace. Work is organised in Spaces (teams or projects), each with members and tasks. ' +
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
      'list_spaces',
      {
        title: 'List spaces',
        description:
          'List the spaces (teams or projects) the user belongs to in their OOffix organisation.',
        annotations: readOnly,
      },
      () =>
        run('list_spaces', false, async () => {
          const spaces = await this.bureaux.findAllForUser(user);
          return {
            data: spaces.map((s) => ({
              id: s.id,
              name: s.nom,
              members: s._count.membres,
              tasks: s.tachesCount,
              alert: s.niveauAlerte !== 'AUCUNE' ? s.niveauAlerte : undefined,
            })),
          };
        }),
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
          const space = await this.bureaux.findOne(spaceId, user);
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
        description: 'List the tasks assigned to the user, plus their personal tasks.',
        inputSchema: {
          includeDone: z.boolean().optional().describe('Include approved tasks (default false)'),
        },
        annotations: readOnly,
      },
      ({ includeDone }) =>
        run('list_my_tasks', false, async () => {
          const tasks = (await this.taches.mesTaches(user)) as unknown as Task[];
          return {
            data: tasks.filter((t) => includeDone || t.statut !== 'VALIDE').map(compactTask),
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
          await this.bureaux.findOne(spaceId, user); // même organisation
          const tasks = (await this.taches.listForBureau(spaceId, user)) as unknown as Task[];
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
          const task = await this.prisma.tache.findFirst({
            where: {
              id: taskId,
              projet: {
                OR: [
                  { bureau: { organisationId: user.organisationId } },
                  { proprietaireId: user.userId },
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
          const alerts = await this.taches.alertes(user);
          return {
            data: {
              attention: alerts.attention.map((t) => ({
                ...compactTask(t as unknown as Task),
                reasons: t.raisons,
              })),
              okCount: alerts.okCount,
              spacesOnAlert: alerts.bureauxEnAlerte.map((b) => ({
                id: b.id,
                name: b.nom,
                level: b.niveauAlerte,
              })),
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
          data: (await this.bureaux.getAValider(user)).map((b) => ({
            spaceId: b.id,
            space: b.nom,
            inProgress: b.enCours,
            waitingForReview: b.aValider,
          })),
        })),
    );

    // --- Création et modification -------------------------------------------------------

    server.registerTool(
      'create_task',
      {
        title: 'Create task',
        description:
          'Create a task. With spaceId it goes into that space (assigned to the user unless assigneeId is given; assigning someone else requires being a manager). Without spaceId it is a personal task.',
        inputSchema: {
          title: z.string().min(2),
          description: z.string().optional(),
          spaceId: z.string().optional(),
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

          let projetId: string;
          if (input.spaceId) {
            const space = await this.prisma.bureau.findFirst({
              where: { id: input.spaceId, organisationId: user.organisationId },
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
              input.assigneeId !== user.userId &&
              !(await this.isSpaceManager(input.spaceId, user))
            ) {
              throw new ForbiddenException(
                'Only a manager of this space can assign a task to someone else',
              );
            }
            projetId = projet.id;
          } else {
            const personal = await this.prisma.projet.findFirst({
              where: { proprietaireId: user.userId, estOrganizer: true },
              select: { id: true },
            });
            projetId = personal?.id ?? (await this.organizer.createPersonal(user.userId)).id;
          }

          const created = await this.organizer.createTache(projetId, user, {
            titre: input.title,
            description: input.description,
            priorite: input.priority,
            dateEcheance: due?.toISOString(),
          });
          // La création côté bureau ignore l'échéance : on la pose ensuite (le créateur
          // est l'assigné, donc autorisé à la modifier).
          if (input.spaceId && due) {
            await this.taches.modifier(created.id, user, { dateEcheance: due.toISOString() });
          }
          if (input.spaceId && input.assigneeId && input.assigneeId !== user.userId) {
            await this.taches.assigner(created.id, user, input.assigneeId, true);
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
          const t = await this.taches.modifier(input.taskId, user, {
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
          const t = (await this.taches.assigner(taskId, user, userId, true)) as unknown as Task;
          return { data: compactTask(t), summary: `Assigned "${t.titre}"` };
        }),
    );

    // --- Avancement ----------------------------------------------------------------------

    const progress = (
      name: string,
      title: string,
      description: string,
      action: (taskId: string) => Promise<unknown>,
      verb: string,
    ) =>
      server.registerTool(
        name,
        { title, description, inputSchema: { taskId: z.string() }, annotations: writes },
        ({ taskId }) =>
          run(name, true, async () => {
            const t = (await action(taskId)) as Task | undefined;
            const label = t?.titre ? `"${t.titre}"` : taskId;
            return { data: t?.id ? compactTask(t) : { ok: true }, summary: `${verb} ${label}` };
          }),
      );

    progress(
      'accept_task',
      'Accept task',
      'Accept a task assigned to the user.',
      (id) => this.taches.accepter(id, user),
      'Accepted',
    );
    progress(
      'start_task',
      'Start task',
      'Start working on a task (starts its timer).',
      (id) => this.taches.demarrer(id, user),
      'Started',
    );
    progress(
      'pause_task',
      'Pause task',
      'Pause a task in progress (stops its timer).',
      (id) => this.taches.pauser(id, user),
      'Paused',
    );
    progress(
      'resume_task',
      'Resume task',
      'Resume a paused task.',
      (id) => this.taches.reprendre(id, user),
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
          const t = (await this.taches.declarer(taskId, user, comment)) as unknown as Task;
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
            user,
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
          await this.taches.creerBlocage(taskId, user, { type: type, cause });
          return { data: { ok: true }, summary: `Blocker: ${cause}` };
        }),
    );

    return server;
  }
}

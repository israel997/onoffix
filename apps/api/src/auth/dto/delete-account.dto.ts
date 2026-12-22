import { IsString, MinLength } from 'class-validator';

export class DeleteAccountDto {
  @IsString()
  @MinLength(1)
  password: string;

  /** Nom de l'organisation courante, retapé à la main pour confirmer. */
  @IsString()
  @MinLength(1)
  organisationName: string;
}

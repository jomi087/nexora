import { IsUUID, IsOptional, IsString, IsNotEmpty } from 'class-validator';

export class SendMessageDto {
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @IsString()
  @IsNotEmpty()
  message: string;
}

import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  UseGuards,
  Req,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface.js';
import { DocumentService } from './document.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedRequest } from '../auth/interface/authenticated-request.interface.js';

const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const PDF_UPLOAD_OPTIONS: MulterOptions = {
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
  },
  fileFilter: (_req, file, callback) => {
    const isPdf =
      file.mimetype === 'application/pdf' ||
      file.originalname.toLowerCase().endsWith('.pdf');

    if (!isPdf) {
      callback(new BadRequestException('Only PDF files are supported'), false);
      return;
    }

    callback(null, true);
  },
};

@Controller('documents')
export class DocumentController {
  constructor(private readonly documentService: DocumentService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async getUserDocuments(@Req() req: AuthenticatedRequest) {
    return this.documentService.getUserDocuments(req.user.sub);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async deleteUserDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentService.deleteUserDocument(id, req.user.sub);
  }

  @Post('upload')
  @Roles('customer')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(FileInterceptor('file', PDF_UPLOAD_OPTIONS))
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException('PDF file is required');
    }

    return this.documentService.processAndSaveDocument(
      file.originalname,
      file.mimetype,
      file.buffer,
      req.user.sub,
    );
  }

  @Post('admin/upload')
  @Roles('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(FileInterceptor('file', PDF_UPLOAD_OPTIONS))
  async adminUpload(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('PDF file is required');
    }

    return this.documentService.processAndSaveDocument(
      file.originalname,
      file.mimetype,
      file.buffer,
      null, // Project-wide document
    );
  }
}

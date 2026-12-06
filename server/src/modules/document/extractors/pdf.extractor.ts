import { BadRequestException, Injectable } from '@nestjs/common';
import { PDFParse } from 'pdf-parse';

@Injectable()
export class PdfExtractor {
  async extract(buffer: Buffer): Promise<string> {
    const parser = new PDFParse({ data: buffer });

    try {
      const result = await parser.getText();
      const text = result.text;

      if (text.includes('\0')) {
        throw new BadRequestException(
          'Unable to extract text from this PDF. This PDF format is currently unsupported.',
        );
      }

      // Reject empty extracted text
      if (!text.trim()) {
        throw new BadRequestException('No readable text found in the PDF.');
      }
      return text;
    } finally {
      await parser.destroy();
    }
  }
}

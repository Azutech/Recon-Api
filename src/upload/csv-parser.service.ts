// src/modules/upload/csv-parser.service.ts

/// <reference types="multer" />
import { Injectable, BadRequestException } from '@nestjs/common';
import { parse } from 'csv-parse';
import { Readable } from 'stream';

export interface ParsedInvoiceRow {
  vendorName: string;
  reference: string;
  amount: string;
  currency: string;
  dueDate: string;
  category: string;
}

export interface ParsedTransactionRow {
  reference: string;
  amount: string;
  currency: string;
  paidAt: string;
  narration?: string;
}

@Injectable()
export class CsvParserService {
  async parseInvoiceCsv(
    file: Express.Multer.File,
  ): Promise<ParsedInvoiceRow[]> {
    const requiredColumns = [
      'vendorName',
      'category',
      'reference',
      'amount',
      'currency',
      'dueDate',
    ];

    const rows = await this.parse<ParsedInvoiceRow>(file, requiredColumns);
    return rows;
  }

  async parseTransactionCsv(
    file: Express.Multer.File,
  ): Promise<ParsedTransactionRow[]> {
    const requiredColumns = ['reference', 'amount', 'currency', 'paidAt'];

    const rows = await this.parse<ParsedTransactionRow>(file, requiredColumns);
    return rows;
  }

  private parse<T>(
    file: Express.Multer.File,
    requiredColumns: string[],
  ): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const results: T[] = [];
      const stream = Readable.from(file.buffer);

      stream
        .pipe(
          parse({
            columns: true, // use first row as headers
            skip_empty_lines: true,
            trim: true,
          }),
        )
        .on('headers', (headers: string[]) => {
          const missing = requiredColumns.filter(
            (col) => !headers.includes(col),
          );
          if (missing.length > 0) {
            reject(
              new BadRequestException(
                `CSV is missing required columns: ${missing.join(', ')}`,
              ),
            );
          }
        })
        .on('data', (row: T) => results.push(row))
        .on('error', (err) => {
          reject(new BadRequestException(`CSV parse error: ${err.message}`));
        })
        .on('end', () => resolve(results));
    });
  }
}

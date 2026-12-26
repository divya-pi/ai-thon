import { AppError } from '../errors.ts';
import type { Body } from '../validation.ts';

export function parseCategoryName({ name }: Body): string {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (trimmed === '') throw new AppError(400, 'Category name is required');
  return trimmed;
}

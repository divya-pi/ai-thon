import { AppError } from '../errors.ts';
import { parseId } from '../validation.ts';
import type { Body } from '../validation.ts';
import type { CategoryRepository, CategoryRow } from './repository.ts';
import { parseCategoryName } from './validation.ts';

export type CategoryService = ReturnType<typeof createCategoryService>;

const toCategory = ({ id, name }: CategoryRow) => ({ id: String(id), name });

export function createCategoryService(categories: CategoryRepository) {
  return {
    create(body: Body) {
      const name = parseCategoryName(body);
      // SQLite's NOCASE only folds English letters, so the key is lower-cased here.
      const nameKey = name.toLowerCase();
      if (categories.nameKeyExists(nameKey)) throw new AppError(409, 'Category already exists');
      return toCategory({ id: categories.insert(name, nameKey), name });
    },

    list: () => ({ data: categories.list().map(toCategory) }),

    remove(rawId: string) {
      const id = parseId(rawId);
      if (id === null || !categories.exists(id)) throw new AppError(404, 'Category not found');
      if (categories.isInUse(id)) throw new AppError(409, 'Category is in use');
      categories.remove(id);
    },
  };
}

import type { ComponentProps } from 'react';
import type { PlanItem } from '../tools/plan';
import type { Icon } from './kit';

/** Each of the plan's items as a symbol: on its card and in the row under it on Today, and at the end of a review. */
export const PLAN_ICONS: Record<PlanItem['kind'], ComponentProps<typeof Icon>['name']> = {
  reviews: 'rectangle.on.rectangle.angled',
  cram: 'calendar',
  new: 'sparkles',
  read: 'book',
  watch: 'play.rectangle',
  ear: 'ear',
  listen: 'headphones',
  drill: 'checklist',
  speak: 'bubble.left.and.bubble.right',
  write: 'square.and.pencil',
  test: 'checkmark.seal',
};

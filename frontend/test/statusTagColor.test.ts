import { describe, expect, it } from 'vitest';

import { statusTagColorList, tagColor } from '../src/utils/statusTagColor';

describe('status tag colors', () => {
  it('maps known statuses case-insensitively', () => {
    expect(tagColor('PAID')).toMatchObject({ value: 'paid', color: 'green' });
    expect(statusTagColorList(['paid', 'unpaid'])).toMatchObject([
      { value: 'paid', color: 'green' },
      { value: 'unpaid', color: 'volcano' },
    ]);
  });

  it('falls back to a plain label for unknown statuses', () => {
    expect(tagColor('custom status')).toEqual({
      value: 'custom status',
      label: 'custom status',
    });
  });
});

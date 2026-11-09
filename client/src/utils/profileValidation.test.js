import { it, expect } from 'vitest';
import validation from './profileValidation';
it.each(['2026/2027', '2025/2026'])('accepts consecutive academic year %s', year => {
  expect(validation.isAcademicYear(year)).toBe(true);
});
it.each(['2026', '2026/2028', '2026/2025', '', null, 2026])('rejects invalid academic year %j', year => {
  expect(validation.isAcademicYear(year)).toBe(false);
});
it.each(['', '91234567', '+968 91234567'])('accepts optional or valid phone %j', phone => {
  expect(validation.isPhoneNumber(phone)).toBe(true);
});
it.each(['abcdefghi', '123', '-------', null, 91234567])('rejects invalid phone %j', phone => {
  expect(validation.isPhoneNumber(phone)).toBe(false);
});

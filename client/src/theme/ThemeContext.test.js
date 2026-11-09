import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { ThemeProvider, useTheme } from './ThemeContext';
const Control = () => { const { theme, toggleTheme } = useTheme(); return <button onClick={toggleTheme}>{theme}</button>; };
beforeEach(() => localStorage.clear());
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); delete document.documentElement.dataset.theme; document.documentElement.style.colorScheme = ''; });
it('toggles and persists the selected theme', () => {
  render(<ThemeProvider><Control /></ThemeProvider>); fireEvent.click(screen.getByRole('button', { name: 'light' }));
  expect(document.documentElement.dataset.theme).toBe('dark'); expect(localStorage.getItem('student-support-theme')).toBe('dark');
});
it('restores a saved dark theme', () => {
  localStorage.setItem('student-support-theme', 'dark'); render(<ThemeProvider><Control /></ThemeProvider>);
  expect(screen.getByRole('button', { name: 'dark' })).toBeInTheDocument();
});
it('falls back to light for an invalid saved value', () => {
  localStorage.setItem('student-support-theme', 'invalid'); render(<ThemeProvider><Control /></ThemeProvider>);
  expect(screen.getByRole('button', { name: 'light' })).toBeInTheDocument();
});
it('continues toggling when browser storage is unavailable', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  render(<ThemeProvider><Control /></ThemeProvider>); fireEvent.click(screen.getByRole('button', { name: 'light' }));
  expect(screen.getByRole('button', { name: 'dark' })).toBeInTheDocument();
});

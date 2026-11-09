import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { vi, beforeEach, it, expect } from 'vitest';
import { get } from './adminApi';
import AdminAccess from './AdminAccess';
vi.mock('./adminApi', () => ({ get: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
const open = (path = '/admin/dashboard') => render(<MemoryRouter initialEntries={[path]}><Routes><Route path='/admin/login' element={<AdminAccess><div>Public login</div></AdminAccess>} /><Route path='/admin/dashboard' element={<AdminAccess><div>Private dashboard</div></AdminAccess>} /></Routes></MemoryRouter>);
it('allows the public login without an authenticated request', () => {
  open('/admin/login'); expect(screen.getByText('Public login')).toBeInTheDocument(); expect(get).not.toHaveBeenCalled();
});
it('renders protected content only after authentication succeeds', async () => {
  let authorize; get.mockReturnValue(new Promise(resolve => { authorize = resolve; })); open();
  expect(screen.queryByText('Private dashboard')).not.toBeInTheDocument(); authorize({});
  expect(await screen.findByText('Private dashboard')).toBeInTheDocument(); expect(get).toHaveBeenCalledWith('/auth/me');
});
it('redirects a rejected session to login without exposing protected content', async () => {
  get.mockRejectedValue(new Error('unauthorized')); open();
  expect(await screen.findByText('Public login')).toBeInTheDocument(); expect(screen.queryByText('Private dashboard')).not.toBeInTheDocument();
});

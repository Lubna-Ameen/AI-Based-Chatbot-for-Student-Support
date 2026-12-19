import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, beforeEach, it, expect } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { get, put } from './adminApi';
import AdminSupportRequests from './AdminSupportRequests';
vi.mock('./adminApi', () => ({ get: vi.fn(), put: vi.fn() }));
const row = { _id: 'DEMO-support', subject: 'DEMO registration advice', studentEmail: 'demo@utas.edu.om', status: 'New', createdAt: '2026-11-01T00:00:00Z' };
beforeEach(() => { vi.resetAllMocks(); get.mockResolvedValue({ data: { requests: [row] } }); });
const open = (path = '/admin/support-requests') => render(<MemoryRouter initialEntries={[path]}><AdminSupportRequests /></MemoryRouter>);
it('updates the displayed support status after a successful save', async () => {
  put.mockResolvedValue({ data: { request: { ...row, status: 'Resolved' } } }); open();
  fireEvent.change(await screen.findByLabelText('Status'), { target: { value: 'Resolved' } });
  await waitFor(() => expect(screen.getByLabelText('Status')).toHaveValue('Resolved'));
  expect(put).toHaveBeenCalledWith('/support-requests/DEMO-support/status', { status: 'Resolved' });
});
it('preserves the prior status when saving fails', async () => {
  put.mockRejectedValue(new Error('offline')); open();
  fireEvent.change(await screen.findByLabelText('Status'), { target: { value: 'Resolved' } });
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to update');
  expect(screen.getByLabelText('Status')).toHaveValue('New');
});
it('recovers from a load failure through Refresh', async () => {
  get.mockRejectedValueOnce(new Error('offline')); open();
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load');
  fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
  expect(await screen.findByText(row.subject)).toBeInTheDocument(); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('opens the request named by the notification and sends an in-place reply', async () => {
  get.mockResolvedValue({ data: { requests: [row, { ...row, _id: 'other', subject: 'Other request' }] } });
  const studentReply = 'Contact your advisor before registering.';
  put.mockResolvedValue({ data: { request: { ...row, studentReply } } });
  open('/admin/support-requests?request=DEMO-support');
  expect(await screen.findByText(row.subject)).toBeInTheDocument();
  expect(screen.queryByText('Other request')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Reply to student'), { target: { value: studentReply } });
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
  expect(await screen.findByText(studentReply)).toBeInTheDocument();
  expect(put).toHaveBeenCalledWith('/support-requests/DEMO-support/status', { status: 'New', studentReply });
});

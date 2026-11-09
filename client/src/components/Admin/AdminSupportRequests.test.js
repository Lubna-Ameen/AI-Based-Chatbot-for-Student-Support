import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, beforeEach, it, expect } from 'vitest';
import { get, put } from './adminApi';
import AdminSupportRequests from './AdminSupportRequests';
vi.mock('./adminApi', () => ({ get: vi.fn(), put: vi.fn() }));
const row = { _id: 'DEMO-support', subject: 'DEMO registration advice', studentEmail: 'demo@utas.edu.om', status: 'New', createdAt: '2026-11-01T00:00:00Z' };
beforeEach(() => { vi.resetAllMocks(); get.mockResolvedValue({ data: { requests: [row] } }); });
it('updates the displayed support status after a successful save', async () => {
  put.mockResolvedValue({ data: { request: { ...row, status: 'Resolved' } } }); render(<AdminSupportRequests />);
  fireEvent.change(await screen.findByLabelText('Status'), { target: { value: 'Resolved' } });
  await waitFor(() => expect(screen.getByLabelText('Status')).toHaveValue('Resolved'));
  expect(put).toHaveBeenCalledWith('/support-requests/DEMO-support/status', { status: 'Resolved' });
});
it('preserves the prior status when saving fails', async () => {
  put.mockRejectedValue(new Error('offline')); render(<AdminSupportRequests />);
  fireEvent.change(await screen.findByLabelText('Status'), { target: { value: 'Resolved' } });
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to update');
  expect(screen.getByLabelText('Status')).toHaveValue('New');
});
it('recovers from a load failure through Refresh', async () => {
  get.mockRejectedValueOnce(new Error('offline')); render(<AdminSupportRequests />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load');
  fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
  expect(await screen.findByText(row.subject)).toBeInTheDocument(); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

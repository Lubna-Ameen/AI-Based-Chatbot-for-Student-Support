import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, beforeEach, afterEach, it, expect } from 'vitest';
import axios from 'axios';
import Notifications from './Notifications';
vi.mock('axios');
vi.mock('./Navbar', () => ({ default: () => null }));
const notification = { _id: 'DEMO-notice', title: 'Support resolved', message: 'Your DEMO request was resolved.', isRead: false };
beforeEach(() => { vi.resetAllMocks(); localStorage.setItem('studentUser', JSON.stringify({ email: 'demo@utas.edu.om' })); });
afterEach(() => localStorage.clear());
const open = () => render(<MemoryRouter><Notifications /></MemoryRouter>);
it('loads notifications and marks a notification read after server confirmation', async () => {
  axios.get.mockResolvedValue({ data: { notifications: [notification] } });
  axios.patch.mockResolvedValue({ data: { success: true } });
  open();
  await screen.findByText(notification.title);
  expect(screen.getByText('1 unread')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /mark as read/i }));
  await waitFor(() => expect(screen.queryByRole('button', { name: /mark as read/i })).not.toBeInTheDocument());
  expect(axios.patch).toHaveBeenCalledWith('http://localhost:3002/student/notifications/DEMO-notice/read', { email: 'demo@utas.edu.om' }, { withCredentials: true });
});
it('keeps a notification unread when the update fails', async () => {
  axios.get.mockResolvedValue({ data: { notifications: [notification] } });
  axios.patch.mockRejectedValue(new Error('offline'));
  open();
  fireEvent.click(await screen.findByRole('button', { name: /mark as read/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to mark');
  expect(screen.getByText('1 unread')).toBeInTheDocument();
});
it('shows a load error without inventing notifications', async () => {
  axios.get.mockRejectedValue(new Error('offline')); open();
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load');
  expect(screen.getByText('No notifications yet')).toBeInTheDocument();
});
it('handles malformed stored identity without making a request', async () => {
  localStorage.setItem('studentUser', '{invalid'); open();
  expect(await screen.findByText('No notifications yet')).toBeInTheDocument();
  expect(axios.get).not.toHaveBeenCalled();
});

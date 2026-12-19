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
it('verifies the linked address and enables the email switch without opting in', async () => {
  const channels = { inApp: 'available', email: 'verificationRequired', sms: 'notConfigured' };
  const preferences = { inApp: true, email: false, sms: false, academicSupport: true };
  axios.get.mockImplementation(async (url) => ({ data: url.endsWith('/notification-preferences')
    ? { channels, preferences } : { notifications: [] } }));
  axios.post.mockResolvedValueOnce({ data: { success: true } })
    .mockResolvedValueOnce({ data: { channels: { ...channels, email: 'available' } } });
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Notification Preferences' }));
  expect(await screen.findByRole('switch', { name: 'Email notifications' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
  expect(await screen.findByText(/the code expires/i)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: 'a'.repeat(32) } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  expect(await screen.findByText(/email verified/i)).toBeInTheDocument();
  const channel = screen.getByRole('switch', { name: 'Email notifications' });
  expect(channel).toBeEnabled();
  expect(channel).not.toBeChecked();
  expect(axios.put).not.toHaveBeenCalled();
});
it('loads account preferences, disables unavailable channels and saves changes', async () => {
  const channels = { inApp: 'available', email: 'available', sms: 'notConfigured' };
  const preferences = { inApp: true, email: false, sms: false, academicSupport: true };
  axios.get.mockImplementation(async (url) => ({ data: url.endsWith('/notification-preferences')
    ? { channels, preferences } : { notifications: [] } }));
  axios.put.mockResolvedValue({ data: { channels, preferences: { ...preferences, inApp: false, email: true } } });
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Notification Preferences' }));
  fireEvent.click(await screen.findByRole('switch', { name: 'In-app notifications' }));
  fireEvent.click(screen.getByRole('switch', { name: 'Email notifications' }));
  expect(screen.getByRole('switch', { name: 'SMS notifications' })).toBeDisabled();
  expect(screen.getByText('Not Configured')).toBeInTheDocument();
  expect(screen.getAllByRole('switch')).toHaveLength(3);
  expect(screen.queryByText('Notification categories')).toBeNull();
  expect(screen.queryByText(/SMS requires/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }));
  expect(await screen.findByText('Preferences saved.')).toBeInTheDocument();
  expect(axios.put).toHaveBeenCalledWith(
    expect.stringContaining('/student/notification-preferences'),
    { preferences: { inApp: false, email: true, sms: false, language: 'en' } },
    { withCredentials: true, params: { email: 'demo@utas.edu.om' } },
  );
});
it('explains an SMTP outage and allows opting out without allowing a new opt-in', async () => {
  const channels = { inApp: 'available', email: 'deliveryUnavailable', sms: 'notConfigured' };
  const preferences = { inApp: true, email: true, sms: false, academicSupport: true };
  axios.get.mockImplementation(async (url) => ({ data: url.endsWith('/notification-preferences')
    ? { channels, preferences } : { notifications: [] } }));
  axios.put.mockResolvedValue({ data: { channels, preferences: { ...preferences, email: false } } });
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Notification Preferences' }));
  const email = await screen.findByRole('switch', { name: 'Email notifications' });
  expect(email).toHaveAccessibleDescription('Email delivery is temporarily unavailable');
  expect(email).toBeChecked();
  fireEvent.click(email);
  expect(email).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }));
  expect(await screen.findByText('Preferences saved.')).toBeInTheDocument();
  expect(axios.put.mock.calls[0][1].preferences.email).toBe(false);
});
it('persists the unread-only view and allows returning to all notifications', async () => {
  axios.get.mockResolvedValue({data: {notifications: [notification, {
    _id: 'prior', title: 'Prior update', isRead: true,
  }]}});
  const view = open();
  expect(await screen.findByText('Prior update')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Show notifications'), {target: {value: 'unread'}});
  expect(screen.queryByText('Prior update')).not.toBeInTheDocument();
  view.unmount();
  open();
  expect(await screen.findByText(notification.title)).toBeInTheDocument();
  expect(screen.queryByText('Prior update')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Show notifications'), {target: {value: 'all'}});
  expect(screen.getByText('Prior update')).toBeInTheDocument();
});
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

it('starts collapsed and keeps unsaved edits when reopened', async () => {
  const preferences = { inApp: true, email: false, sms: false, academicSupport: true };
  axios.get.mockImplementation(async url => ({ data: url.endsWith('/notification-preferences')
    ? { preferences, channels: { inApp: 'available', email: 'notConfigured', sms: 'notConfigured' } }
    : { notifications: [] } }));
  open();
  const heading = await screen.findByRole('button', { name: 'Notification Preferences' });
  expect(heading).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('switch')).toBeNull();
  fireEvent.click(heading);
  expect(heading).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(await screen.findByRole('switch', { name: 'In-app notifications' }));
  fireEvent.click(heading);
  expect(screen.queryByRole('button', { name: 'Save preferences' })).toBeNull();
  fireEvent.click(heading);
  expect(screen.getByRole('switch', { name: 'In-app notifications' })).not.toBeChecked();
  expect(axios.put).not.toHaveBeenCalled();
});

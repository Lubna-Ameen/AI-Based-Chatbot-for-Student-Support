import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import axios from 'axios';
import StudentDashboard from './StudentDashboard';
import Chatbot from '../Chatbot';

vi.mock('axios');
const student = { _id: 'student-1', email: 'student@example.test', name: 'Student', role: 'student' };
let scroll;
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.setItem('studentUser', JSON.stringify(student));
  scroll = vi.fn();
  vi.stubGlobal('innerWidth', 1200);
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scroll });
  axios.get.mockImplementation(async url => ({ data: url.endsWith('/student/me') ? { student } : { requests: [], notifications: [] } }));
});
afterEach(() => { vi.unstubAllGlobals(); delete Element.prototype.scrollIntoView; });

const Location = () => {
  const location = useLocation();
  const navigate = useNavigate();
  return <><output data-testid="route">{location.pathname}{location.hash}</output><button onClick={() => navigate(-1)}>Back</button><button onClick={() => navigate(1)}>Forward</button></>;
};
const renderPortal = (entry = '/student/dashboard') => render(
  <MemoryRouter initialEntries={[entry]}>
    <Location />
    <Routes>
      <Route path="/student/dashboard" element={<StudentDashboard />} />
      <Route path="/chatbot" element={<Chatbot />} />
    </Routes>
  </MemoryRouter>
);
const sidebar = () => within(screen.getByRole('navigation', { name: 'Student portal navigation' }));
const openMenu = () => {
  if (screen.getByRole('button', { name: 'Toggle student portal menu' }).getAttribute('aria-expanded') === 'false') {
    fireEvent.click(screen.getByRole('button', { name: 'Toggle student portal menu' }));
  }
};
const expectSupportDestination = async () => {
  expect(await screen.findByRole('heading', { name: 'Support Request Center' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /my support timeline/i })).toBeInTheDocument();
  await waitFor(() => expect(scroll.mock.instances).toContain(document.getElementById('academic-support')));
  openMenu();
  expect(sidebar().getByRole('link', { name: 'Academic Support' })).toHaveClass('is-active');
  expect(sidebar().getByRole('link', { name: 'Dashboard' })).not.toHaveClass('is-active');
  expect(document.querySelectorAll('#academic-support')).toHaveLength(1);
};

it('opens the existing support section from the sidebar and updates the active item', async () => {
  renderPortal();
  await screen.findByRole('heading', { name: 'Support Request Center' });
  expect(sidebar().getByRole('link', { name: 'Dashboard' })).toHaveClass('is-active');
  expect(sidebar().getByRole('link', { name: 'Academic Support' })).not.toHaveClass('is-active');
  fireEvent.click(sidebar().getByRole('link', { name: 'Academic Support' }));
  expect(screen.getByTestId('route')).toHaveTextContent('/student/dashboard#academic-support');
  expect(screen.getByRole('button', { name: 'Toggle student portal menu' })).toHaveAttribute('aria-expanded', 'false');
  await expectSupportDestination();
  fireEvent.click(sidebar().getByRole('link', { name: 'Dashboard' }));
  openMenu();
  expect(sidebar().getByRole('link', { name: 'Dashboard' })).toHaveClass('is-active');
  expect(sidebar().getByRole('link', { name: 'Academic Support' })).not.toHaveClass('is-active');
  fireEvent.click(screen.getByRole('button', { name: 'Back', exact: true }));
  await expectSupportDestination();
  fireEvent.click(screen.getByRole('button', { name: 'Forward', exact: true }));
  expect(sidebar().getByRole('link', { name: 'Dashboard' })).toHaveClass('is-active');
});

it('resolves a direct support hash after the authenticated student finishes loading', async () => {
  let resolveStudent;
  const pending = new Promise(resolve => { resolveStudent = resolve; });
  axios.get.mockImplementation(url => url.endsWith('/student/me') ? pending : Promise.resolve({ data: { requests: [], notifications: [] } }));
  renderPortal('/student/dashboard#academic-support');
  expect(screen.getByText('Loading your dashboard...')).toBeInTheDocument();
  expect(scroll).not.toHaveBeenCalled();
  resolveStudent({ data: { student } });
  await expectSupportDestination();
  expect(axios.get).toHaveBeenCalledWith('http://localhost:3002/student/support-requests', expect.objectContaining({ withCredentials: true }));
});

it('preserves chatbot support transfer when navigating to the support hash', async () => {
  const question = 'How can I improve my quiz marks?';
  const answer = 'Review feedback and practise the topics you missed.';
  axios.post.mockResolvedValue({ data: { answer } });
  renderPortal('/chatbot');
  fireEvent.change(screen.getByLabelText('Your question'), { target: { value: question } });
  fireEvent.click(screen.getByRole('button', { name: /submit question/i }));
  await screen.findByText(answer);
  fireEvent.click(screen.getByRole('button', { name: 'Need Academic Support' }));
  await expectSupportDestination();
  await waitFor(() => expect(screen.getByLabelText('Subject')).toHaveValue(question));
  expect(screen.getByLabelText('Request details').value).toContain(answer);
  expect(screen.getByTestId('route')).toHaveTextContent('/student/dashboard#academic-support');
});

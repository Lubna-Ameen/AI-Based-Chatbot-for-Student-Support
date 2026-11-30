import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import axios from 'axios';
import StudentDashboard from './StudentDashboard';
import Chatbot from '../Chatbot';
import { LanguageProvider } from '../../language/LanguageContext';
import { ThemeProvider } from '../../theme/ThemeContext';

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

it.each([390, 768, 1280])('switches language and theme and logs out from the sidebar at %ipx', async (width) => {
  vi.stubGlobal('innerWidth', width);
  localStorage.setItem('portalLanguage', 'en');
  localStorage.setItem('student-support-theme', 'light');
  axios.post.mockResolvedValue({ data: { success: true } });
  const { container } = render(
    <ThemeProvider><LanguageProvider><MemoryRouter initialEntries={['/student/dashboard']}>
      <Location />
      <Routes>
        <Route path="/student/dashboard" element={<StudentDashboard />} />
        <Route path="/login" element={<h1>Login</h1>} />
      </Routes>
    </MemoryRouter></LanguageProvider></ThemeProvider>
  );
  try {
    await screen.findByRole('heading', { name: 'Support Request Center' });
    const header = within(container.querySelector('.student-dashboard-navbar'));
    expect(header.queryByRole('button', { name: 'Logout' })).not.toBeInTheDocument();
    const theme = header.getByRole('button', { name: 'Switch to dark mode' });
    expect(theme.textContent).toBe('');
    const moon = theme.querySelector('path').getAttribute('d');
    fireEvent.click(theme);
    expect(header.getByRole('button', { name: 'Switch to light mode' })).toBe(theme);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(theme.querySelector('path').getAttribute('d')).not.toBe(moon);
    fireEvent.click(theme);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(theme.querySelector('path')).toHaveAttribute('d', moon);

    const language = header.getByRole('button', { name: 'العربية' });
    expect(language).toHaveTextContent(/^ع$/);
    fireEvent.click(language);
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(header.getByRole('button', { name: 'English' })).toHaveTextContent(/^ENG$/);
    const menu = header.getByRole('button', { expanded: width > 960 });
    if (width <= 960) fireEvent.click(menu);
    expect(within(screen.getByRole('complementary')).getByRole('button', { name: 'تسجيل الخروج' })).toBeInTheDocument();
    fireEvent.click(language);
    expect(document.documentElement).toHaveAttribute('dir', 'ltr');
    const logout = screen.getByRole('button', { name: 'Logout' });
    expect(screen.getByRole('complementary')).toContainElement(logout);
    fireEvent.click(logout);
    await screen.findByRole('heading', { name: 'Login' });
    expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/student\/auth\/logout$/), {}, { withCredentials: true });
    expect(localStorage.getItem('studentUser')).toBeNull();
  } finally {
    localStorage.removeItem('portalLanguage');
    localStorage.removeItem('student-support-theme');
  }
});

it.each([320, 375, 390, 768, 1024])('keeps the English name isolated in the Arabic welcome heading at %ipx', async (width) => {
  vi.stubGlobal('innerWidth', width);
  const name = 'Noor Al-Rawahi';
  axios.get.mockImplementation(async url => ({ data: url.endsWith('/student/me') ? {
    student: { ...student, name },
  } : { requests: [], notifications: [] } }));
  localStorage.setItem('portalLanguage', 'ar');
  try {
    render(<LanguageProvider><MemoryRouter><StudentDashboard /></MemoryRouter></LanguageProvider>);
    const heading = await screen.findByRole('heading', { level: 1, name: new RegExp(name) });
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(heading.querySelector('bdi.student-welcome-name')).toHaveTextContent(name);
    const dashboard = heading.closest('main');
    const menu = within(dashboard.querySelector('.student-dashboard-navbar')).getByRole('button', { expanded: width > 960 });
    const actions = within(heading.closest('header')).getAllByRole('link');
    expect(actions.map((link) => link.getAttribute('href'))).toEqual([
      '/student/dashboard#academic-support', '/chatbot', '/chatbot#suggested-questions',
    ]);
    fireEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', String(width <= 960));
    expect(dashboard.classList.contains('sidebar-open')).toBe(width <= 960);
    expect(actions.every((link) => link.isConnected)).toBe(true);
    fireEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', String(width > 960));
  } finally {
    localStorage.removeItem('portalLanguage');
  }
});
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

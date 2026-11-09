import { render, screen } from '@testing-library/react';
import { vi, beforeEach, it, expect } from 'vitest';
import { get } from './adminApi';
import AdminRiskMonitoring from './AdminRiskMonitoring';
vi.mock('./adminApi', () => ({ get: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
it('displays distinct healthy, monitor, and critical indicators', async () => {
  get.mockResolvedValue({ data: { thresholdsConfigured: { lowGpa: true, attendance: true }, students: [
    { studentId: 'DEMO1', name: 'Healthy demo', academicWarnings: [] },
    { studentId: 'DEMO2', name: 'Monitor demo', academicWarnings: ['Advisor meeting'] },
    { studentId: 'DEMO3', name: 'Critical demo', lowGpa: true, academicWarnings: [] },
  ] } });
  render(<AdminRiskMonitoring />);
  expect(await screen.findByText('Critical')).toBeInTheDocument();
  expect(screen.getByText('Monitor')).toBeInTheDocument(); expect(screen.getByText('Healthy')).toBeInTheDocument();
  expect(screen.queryByText('Low-GPA threshold is not configured.')).not.toBeInTheDocument();
});
it('shows missing thresholds and an empty verified-record state', async () => {
  get.mockResolvedValue({ data: { students: [], thresholdsConfigured: {} } }); render(<AdminRiskMonitoring />);
  expect(await screen.findByText('Low-GPA threshold is not configured.')).toBeInTheDocument();
  expect(screen.getByText('Attendance threshold is not configured.')).toBeInTheDocument();
  expect(screen.getByText('No verified records available')).toBeInTheDocument();
});
it('shows the API failure without displaying invented risk rows', async () => {
  get.mockRejectedValue(new Error('offline')); render(<AdminRiskMonitoring />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load risk monitoring data.');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

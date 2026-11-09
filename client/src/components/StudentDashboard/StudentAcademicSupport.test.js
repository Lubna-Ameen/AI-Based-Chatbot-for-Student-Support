import {render, screen, fireEvent, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach, expect, it, vi} from 'vitest';
import axios from 'axios';
import StudentAcademicSupport from './StudentAcademicSupport';
vi.mock('axios');
const student = {email:'registered@utas.edu.om'};
const existing = {_id:'old',subject:'Previous issue',message:'A previously submitted request.',category:'Course Registration',preferredContact:'Phone',status:'In Progress',createdAt:'2026-11-01T08:00:00Z'};
beforeEach(() => {
  vi.resetAllMocks();
  axios.get.mockResolvedValue({data:{requests:[existing]}});
  axios.post.mockResolvedValue({data:{message:'Academic support request submitted successfully.',request:{...existing,_id:'new',subject:'New issue',preferredContact:'Email',status:'New'}}});
});
it('rejects a short subject without submitting a support request', async () => {
  render(<MemoryRouter><StudentAcademicSupport student={student} /></MemoryRouter>);
  await screen.findByText('Previous issue');
  fireEvent.change(screen.getByLabelText('Subject'), {target:{value:'ab'}});
  fireEvent.click(screen.getByRole('button', {name:'Submit Request'}));
  expect(await screen.findByText('Please add a short subject line.')).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled();
});
it('rejects insufficient request details without submitting', async () => {
  render(<MemoryRouter><StudentAcademicSupport student={student} /></MemoryRouter>);
  await screen.findByText('Previous issue');
  fireEvent.change(screen.getByLabelText('Subject'), {target:{value:'DEMO course advice'}});
  fireEvent.change(screen.getByLabelText('Request details'), {target:{value:'Too short'}});
  fireEvent.click(screen.getByRole('button', {name:'Submit Request'}));
  expect(await screen.findByText('Please include enough detail for the support team to review your request.')).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled();
});
it('reports a submission failure and preserves the student request details', async () => {
  axios.post.mockRejectedValue({response:{data:{message:'Support service unavailable'}}});
  render(<MemoryRouter><StudentAcademicSupport student={student} /></MemoryRouter>);
  await screen.findByText('Previous issue');
  fireEvent.change(screen.getByLabelText('Subject'), {target:{value:'DEMO course advice'}});
  fireEvent.change(screen.getByLabelText('Request details'), {target:{value:'Please help me choose courses for next semester.'}});
  fireEvent.click(screen.getByRole('button', {name:'Submit Request'}));
  expect(await screen.findByText('Support service unavailable')).toBeInTheDocument();
  expect(screen.getByLabelText('Subject')).toHaveValue('DEMO course advice');
  expect(screen.getByRole('button', {name:'Submit Request'})).toBeEnabled();
});
it('shows a fixed Email contact and registered address while preserving history and submission',async () => {
  render(<MemoryRouter><StudentAcademicSupport student={student} /></MemoryRouter>);
  expect(screen.getByLabelText('Contact method')).toHaveTextContent('Email (registered@utas.edu.om)');
  expect(screen.getAllByRole('combobox')).toHaveLength(2);
  expect(screen.queryByRole('option',{name:'Phone'})).not.toBeInTheDocument();
  expect(screen.queryByRole('option',{name:/portal message/i})).not.toBeInTheDocument();
  await screen.findByText('Previous issue');
  expect(screen.getByText('In Progress')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Subject'),{target:{value:'New issue'}});
  fireEvent.change(screen.getByLabelText('Request details'),{target:{value:'Please help me select next semester courses.'}});
  fireEvent.click(screen.getByRole('button',{name:'Submit Request'}));
  await screen.findByText('Academic support request submitted successfully.');
  expect(axios.post).toHaveBeenCalledWith('http://localhost:3002/student/support-requests',{
    category:'Course Registration',subject:'New issue',priority:'Medium',preferredContact:'Email',message:'Please help me select next semester courses.'
  },{withCredentials:true});
  expect(screen.getByText('Previous issue')).toBeInTheDocument();
  expect(screen.getByText('New issue')).toBeInTheDocument();
  expect(screen.getByLabelText('Contact method')).toHaveTextContent(student.email);
});
it('chatbot escalation cannot reintroduce a legacy contact method',async () => {
  render(<MemoryRouter initialEntries={[{pathname:'/student/dashboard',state:{supportTransfer:{subject:'Transferred issue',description:'An unresolved academic concern from the chatbot.',preferredContact:'Phone'}}}]}><StudentAcademicSupport student={student} /></MemoryRouter>);
  await waitFor(() => expect(screen.getByLabelText('Subject')).toHaveValue('Transferred issue'));
  fireEvent.click(screen.getByRole('button',{name:'Submit Request'}));
  await waitFor(() => expect(axios.post).toHaveBeenCalled());
  expect(axios.post.mock.calls[0][1].preferredContact).toBe('Email');
  expect(screen.getByLabelText('Contact method')).toHaveTextContent(student.email);
});

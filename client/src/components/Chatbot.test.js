import {render, screen, fireEvent, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach, expect, it, vi} from 'vitest';
import axios from 'axios';
import Chatbot from './Chatbot';
vi.mock('axios');
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.setItem('studentUser',JSON.stringify({email:'one@utas.edu.om'}));
  axios.delete.mockResolvedValue({data:{success:true}});
});
const renderChat = () => render(<MemoryRouter><Chatbot /></MemoryRouter>);
it('sends a quiz question unchanged and displays the study advice returned by the backend', async () => {
  const question = 'How can I improve my mark in this quiz?';
  const answer = 'Review instructor feedback and practise similar questions under timed conditions.';
  axios.post.mockResolvedValue({data:{answer, intents:['assessment']}});
  renderChat();
  fireEvent.change(screen.getByLabelText('Your question'), {target:{value:question}});
  fireEvent.click(screen.getByRole('button', {name:/submit question/i}));
  await screen.findByText(answer);
  expect(axios.post).toHaveBeenCalledWith('http://localhost:3002/student/chatbot', {question}, {withCredentials:true});
  expect(screen.queryByText(/remaining plan credits|graduation requirements/i)).not.toBeInTheDocument();
});
it('sends the exact academic problem to the existing authenticated chatbot route',async () => {
  axios.post.mockResolvedValue({data:{engine:'local-academic-advisor-v2',answer:'Database Systems is recorded failed. Review a retake with your advisor. Which topics were difficult?'}});
  renderChat();
  fireEvent.change(screen.getByLabelText('Your question'),{target:{value:'I failed Database Systems'}});
  fireEvent.click(screen.getByRole('button',{name:/submit question/i}));
  await screen.findByText(/Database Systems is recorded failed/);
  expect(axios.post).toHaveBeenCalledWith('http://localhost:3002/student/chatbot',{question:'I failed Database Systems'},{withCredentials:true});
  expect(screen.getByRole('button',{name:'Need Academic Support'})).toBeInTheDocument();
});
it('identifies an outdated backend rather than showing its provider-configuration error',async () => {
  axios.post.mockResolvedValue({data:{answer:'No AI provider is configured for general academic questions.'}});
  renderChat();
  fireEvent.change(screen.getByLabelText('Your question'),{target:{value:'I failed Database Systems'}});
  fireEvent.click(screen.getByRole('button',{name:/submit question/i}));
  await screen.findByText(/API is running an outdated backend/);
  expect(screen.queryByText(/No AI provider is configured/)).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Need Academic Support'})).toBeInTheDocument();
});
it('uploads binary PDF once and keeps the next question in the same session',async () => {
  axios.post.mockImplementation(async url => ({data:url.endsWith('/document') ? {extractable:true} : {answer:'Grounded document answer'}}));
  const {container} = renderChat();
  const file = new File(['%PDF-1.4 text'],'exam.pdf',{type:'application/pdf'});
  fireEvent.change(container.querySelector('input[type=file]'),{target:{files:[file]}});
  fireEvent.change(screen.getByLabelText('Your question'),{target:{value:'Summarize my PDF'}});
  fireEvent.click(screen.getByRole('button',{name:/submit question/i}));
  await screen.findByText('Grounded document answer');
  expect(axios.post).toHaveBeenNthCalledWith(1,'http://localhost:3002/student/chatbot/document',file,expect.objectContaining({withCredentials:true,headers:{'Content-Type':'application/pdf'}}));
  fireEvent.change(screen.getByLabelText('Your question'),{target:{value:'What does it say about databases?'}});
  fireEvent.click(screen.getByRole('button',{name:/submit question/i}));
  await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(3));
  expect(axios.post.mock.calls[2][1]).toEqual({question:'What does it say about databases?'});
});
it('offers conversation without calculator fields and clears the conversation on request',async () => {
  axios.post.mockResolvedValue({data:{answer:'Your current CGPA is 2.30.'}});
  const {container} = renderChat();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(container.querySelector('input[type=number]')).toBeNull();
  expect(screen.queryByRole('group')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Your question')).toHaveAttribute('lang','en');
  fireEvent.change(screen.getByLabelText('Your question'),{target:{value:'What is my GPA?'}});
  fireEvent.click(screen.getByRole('button',{name:/submit question/i}));
  await screen.findByText('Your current CGPA is 2.30.');
  expect(axios.post.mock.calls[0][1]).toEqual({question:'What is my GPA?'});
  fireEvent.click(screen.getByRole('button',{name:/new conversation/i}));
  await waitFor(() => expect(screen.queryByText('Your current CGPA is 2.30.')).not.toBeInTheDocument());
  expect(axios.delete).toHaveBeenCalledWith('http://localhost:3002/student/chatbot/context',{withCredentials:true});
});
it('does not send a question when the PDF upload fails',async () => {
  axios.post.mockRejectedValue({response:{data:{message:'PDF rejected'}}});
  const {container} = renderChat();
  fireEvent.change(container.querySelector('input[type=file]'),{target:{files:[new File(['%PDF-'],'bad.pdf',{type:'application/pdf'})]}});
  fireEvent.change(screen.getByLabelText('Your question'),{target:{value:'Read my PDF'}});
  fireEvent.click(screen.getByRole('button',{name:/submit question/i}));
  await screen.findByText('PDF rejected');
  expect(axios.post).toHaveBeenCalledTimes(1);
});

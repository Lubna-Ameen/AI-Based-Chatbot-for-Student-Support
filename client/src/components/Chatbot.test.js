import {render, screen, fireEvent, waitFor, within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach, expect, it, vi} from 'vitest';
import axios from 'axios';
import Chatbot from './Chatbot';
import {LanguageProvider} from '../language/LanguageContext';
vi.mock('axios');
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.setItem('studentUser',JSON.stringify({email:'one@utas.edu.om'}));
  axios.delete.mockResolvedValue({data:{success:true}});
});
const renderChat = () => render(<MemoryRouter><Chatbot /></MemoryRouter>);
it.each([320, 375, 390, 768, 1280])('prefills all suggestions in both directions at %ipx', (width) => {
  vi.stubGlobal('innerWidth', width);
  localStorage.setItem('portalLanguage', 'en');
  try {
    const {container} = render(
      <LanguageProvider><MemoryRouter initialEntries={['/chatbot#suggested-questions']}><Chatbot /></MemoryRouter></LanguageProvider>
    );
    const section = container.querySelector('#suggested-questions');
    const input = screen.getByRole('textbox');
    for (const [direction, heading] of [['ltr', 'Suggested Questions'], ['rtl', 'أسئلة مقترحة']]) {
      expect(section.closest('main')).toHaveAttribute('dir', direction);
      expect(within(section).getByText(heading)).toBeInTheDocument();
      const rows = within(section).getAllByRole('button');
      expect(rows).toHaveLength(4);
      for (const row of rows) {
        fireEvent.click(row);
        expect(input).toHaveValue(row.textContent);
        expect(input).toHaveFocus();
      }
      if (direction === 'ltr') fireEvent.click(screen.getByRole('button', {name: 'العربية'}));
    }
    expect(axios.post).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    localStorage.removeItem('portalLanguage');
  }
});
it('opens suggested questions from the dashboard link and submits only after review', async () => {
  axios.post.mockResolvedValue({data: {answer: 'Academic guidance', language: 'en'}});
  render(<MemoryRouter initialEntries={['/chatbot#suggested-questions']}><Chatbot /></MemoryRouter>);
  const suggestion = screen.getByRole('button', {name: 'How do I add or drop a course?'});
  expect(suggestion.closest('details')).toHaveAttribute('open');
  fireEvent.click(suggestion);
  expect(screen.getByRole('textbox')).toHaveValue('How do I add or drop a course?');
  expect(axios.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name: /submit question/i}));
  expect(await screen.findByText('Academic guidance')).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(expect.stringContaining('/student/chatbot'),
    {question: 'How do I add or drop a course?', language: 'auto'}, {withCredentials: true});
});
it.each([
  ['auto', 'ar', 'rtl'],
  ['en', 'en', 'ltr'],
  ['ar', 'ar', 'rtl'],
])('preserves %s for mixed-language GPA requests', async (preference, language, direction) => {
  const question = 'ويش الفرق بين Semester GPA وLevel CGPA وOverall CGPA؟';
  const answer = 'GPA response';
  axios.post.mockResolvedValue({data: {answer}});
  const {container} = renderChat();
  fireEvent.change(container.querySelector('#chatbot-language'), {target: {value: preference}});
  fireEvent.change(container.querySelector('textarea'), {target: {value: question}});
  fireEvent.click(container.querySelector('button[type=submit]'));
  const reply = await screen.findByText(answer);
  expect(axios.post).toHaveBeenCalledWith('http://localhost:3002/student/chatbot',
    {question, language: preference}, {withCredentials: true});
  expect(reply).toHaveAttribute('lang', language);
  expect(reply).toHaveAttribute('dir', direction);
});
it.each([
  ['How is CGPA calculated?', 'According to UTAS Academic Regulations, Article 83, divide the grade points by the included credits.', 'en', 'ltr'],
  ['كيف يحسب المعدل؟', 'وفقًا للمادة 83 من اللائحة الأكاديمية، تُقسم نقاط التقدير على الساعات المحتسبة.', 'ar', 'rtl'],
])('displays %s as plain conversational text even when citations are supplied', async (question, answer, language, direction) => {
  const url = 'https://www.utas.edu.om/Portals/0/pdf/academic-regulations.pdf';
  axios.post.mockResolvedValue({data:{answer, language, citations:[
    {url, document_title:'UTAS Academic Regulations', section:'Article 83'},
  ]}});
  const {container} = renderChat();
  fireEvent.change(container.querySelector('textarea'), {target:{value:question}});
  fireEvent.click(container.querySelector('button[type=submit]'));
  const reply = await screen.findByText(answer);
  expect(reply).toHaveAttribute('lang', language);
  expect(reply).toHaveAttribute('dir', direction);
  const bubble = reply.closest('.chatbot-answer-bubble');
  expect(bubble.querySelector('a, ul')).toBeNull();
  expect(bubble).not.toHaveTextContent(url);
});
it('sends a quiz question unchanged and displays the study advice returned by the backend', async () => {
  const question = 'How can I improve my mark in this quiz?';
  const answer = 'Review instructor feedback and practise similar questions under timed conditions.';
  axios.post.mockResolvedValue({data:{answer, intents:['assessment']}});
  renderChat();
  fireEvent.change(screen.getByLabelText('Your question'), {target:{value:question}});
  fireEvent.click(screen.getByRole('button', {name:/submit question/i}));
  const reply = await screen.findByText(answer);
  expect(axios.post).toHaveBeenCalledWith('http://localhost:3002/student/chatbot', {question, language:'auto'}, {withCredentials:true});
  expect(reply.closest('.chatbot-answer-bubble')).not.toHaveTextContent(/remaining plan credits|graduation requirements/i);
});
it('sends the exact academic problem to the existing authenticated chatbot route',async () => {
  axios.post.mockResolvedValue({data:{engine:'local-academic-advisor-v2',answer:'Database Systems is recorded failed. Review a retake with your advisor. Which topics were difficult?'}});
  renderChat();
  fireEvent.change(screen.getByLabelText('Your question'),{target:{value:'I failed Database Systems'}});
  fireEvent.click(screen.getByRole('button',{name:/submit question/i}));
  await screen.findByText(/Database Systems is recorded failed/);
  expect(axios.post).toHaveBeenCalledWith('http://localhost:3002/student/chatbot',{question:'I failed Database Systems',language:'auto'},{withCredentials:true});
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
  expect(axios.post.mock.calls[2][1]).toEqual({question:'What does it say about databases?',language:'auto'});
});
it('offers conversation without calculator fields and clears the conversation on request',async () => {
  axios.post.mockResolvedValue({data:{answer:'Your current CGPA is 2.30.'}});
  const {container} = renderChat();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(container.querySelector('input[type=number]')).toBeNull();
  expect(container.querySelector('fieldset')).toBeNull();
  expect(screen.getByLabelText('Your question')).toHaveAttribute('lang','en');
  fireEvent.change(screen.getByLabelText('Your question'),{target:{value:'What is my GPA?'}});
  fireEvent.click(screen.getByRole('button',{name:/submit question/i}));
  await screen.findByText('Your current CGPA is 2.30.');
  expect(axios.post.mock.calls[0][1]).toEqual({question:'What is my GPA?',language:'auto'});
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

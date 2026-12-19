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
it.each([
  ['reg', 'istration'],
  ['How can I imp', 'rove my GPA?'],
  ['كيف أرفع معد', 'لي التراكمي؟'],
  ['التس', 'جيل'],
  ['كيف أراجع GP', 'A الفصل؟'],
  ['Line one\nreg', 'istration'],
])('offers a local inline completion for %s and accepts with Tab without sending', (prefix, suffix) => {
  const { container } = renderChat();
  const input = screen.getByLabelText('Your question');
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: prefix } });
  expect(container.querySelector('.predictive-question-mirror span')).toHaveTextContent(suffix);
  expect(input.parentElement).toContainElement(screen.getByText('Tab ↹'));
  expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(false);
  expect(input).toHaveValue(prefix + suffix);
  expect(screen.queryByText('Tab ↹')).not.toBeInTheDocument();
  expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(true);
  expect(axios.post).not.toHaveBeenCalled();
});

it('dismisses with Escape, respects editing and provides a mobile acceptance button', () => {
  renderChat();
  const input = screen.getByLabelText('Your question');
  input.focus();
  fireEvent.change(input, { target: { value: 'reg' } });
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(screen.queryByRole('button', { name: 'Accept completion' })).toBeNull();
  expect(input).toHaveValue('reg');
  fireEvent.change(input, { target: { value: 'regi' } });
  input.setSelectionRange(1, 1);
  fireEvent.keyUp(input, { key: 'ArrowLeft' });
  expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(true);
  expect(screen.queryByRole('button', { name: 'Accept completion' })).toBeNull();
  input.setSelectionRange(4, 4);
  fireEvent.keyUp(input, { key: 'End' });
  expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(true);
  fireEvent.change(input, { target: { value: 'reg' } });
  fireEvent.click(screen.getByRole('button', { name: 'Accept completion' }));
  expect(input).toHaveValue('registration');
  expect(input).toHaveFocus();
  expect(axios.post).not.toHaveBeenCalled();
});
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
it('renders the returned tutoring language even when the selector is set to English', async () => {
  const question = 'Explain this step in Arabic';
  const answer = 'أنشئ الجداول الرئيسية أولًا.\n\nCREATE TABLE Clubs (club_id INTEGER PRIMARY KEY);';
  axios.post.mockResolvedValue({data: {answer, language: 'ar'}});
  const {container} = renderChat();
  fireEvent.change(container.querySelector('#chatbot-language'), {target: {value: 'en'}});
  fireEvent.change(container.querySelector('textarea'), {target: {value: question}});
  fireEvent.click(container.querySelector('button[type=submit]'));
  const reply = await screen.findByText(/أنشئ الجداول الرئيسية/);
  expect(reply).toHaveAttribute('lang', 'ar');
  expect(reply).toHaveAttribute('dir', 'rtl');
  expect(reply.textContent).toBe(answer);
  expect(axios.post).toHaveBeenCalledWith(expect.stringContaining('/student/chatbot'),
    {question, language: 'en'}, {withCredentials: true});
});
it('keeps visible chat history and automatically retries the same question after reattaching an expired PDF', async () => {
  const {container} = renderChat();
  const file = new File(['%PDF-1.4'], 'brief.pdf', {type: 'application/pdf'});
  axios.post
    .mockResolvedValueOnce({data: {extractable: true, attachmentId: 'old-pdf'}})
    .mockResolvedValueOnce({data: {answer: 'Step 1', language: 'en', conversationId: 'before-restart'}})
    .mockRejectedValueOnce({response: {status: 409, data: {
      code: 'chat_documents_missing', missingAttachmentIds: ['old-pdf'], message: 'Re-upload the PDF.', language: 'en',
    }}})
    .mockResolvedValueOnce({data: {extractable: true, attachmentId: 'new-pdf'}})
    .mockResolvedValueOnce({data: {answer: 'Fresh assignment answer', language: 'en', conversationId: 'after-restart'}});
  const submit = question => {
    fireEvent.change(container.querySelector('textarea'), {target: {value: question}});
    fireEvent.click(container.querySelector('button[type=submit]'));
  };
  fireEvent.change(container.querySelector('input[type=file]'), {target: {files: [file]}});
  submit('Solve the assignment with me');
  await screen.findByText('Step 1');
  submit('Explain the assignment');
  await screen.findByText('Fresh assignment answer');
  expect(screen.getByText('Step 1')).toBeInTheDocument();
  expect(screen.queryByText('Re-upload the PDF.')).not.toBeInTheDocument();
  expect(screen.queryByText(/more information or advisor confirmation/i)).not.toBeInTheDocument();
  expect(axios.post.mock.calls[2][1]).toMatchObject({question: 'Explain the assignment', conversationId: 'before-restart', attachmentIds: ['old-pdf']});
  expect(axios.post.mock.calls[3][1]).toBe(file);
  expect(axios.post.mock.calls[4][1]).toMatchObject({question: 'Explain the assignment', conversationId: 'before-restart', attachmentIds: ['new-pdf']});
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
  await screen.findByText(/academic advisor is temporarily unavailable/);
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
it('attaches both document types and uploads each once', async () => {
  axios.post.mockImplementation(async url => ({data: url.includes('/document') ? {extractable:true} : {answer:'Grounded reply'}}));
  const {container} = renderChat();
  const type = screen.getByLabelText('PDF type');
  const picker = container.querySelector('input[type=file]');
  for (const [value, name] of [['outline','outline.pdf'],['assignment','assignment.pdf']]) {
    fireEvent.change(type,{target:{value}});
    fireEvent.change(picker,{target:{files:[new File(['%PDF-1.4'],name,{type:'application/pdf'})]}});
    expect(screen.getByText(name)).toBeInTheDocument();
  }
  for (const question of ['Summarize both files','What about the deadline?']) {
    fireEvent.change(screen.getByLabelText('Your question'),{target:{value:question}});
    fireEvent.click(screen.getByRole('button',{name:/submit question/i}));
    await waitFor(() => expect(screen.getByLabelText('Your question')).toHaveValue(''));
  }
  expect(axios.post.mock.calls.map(([url])=>url.replace('http://localhost:3002',''))).toEqual([
    '/student/chatbot/document?type=outline','/student/chatbot/document?type=assignment','/student/chatbot','/student/chatbot'
  ]);
});
it('uses the quiz upload slot and explains the attachment limit', () => {
  const {container} = renderChat();
  const type = screen.getByLabelText('PDF type');
  const picker = container.querySelector('input[type=file]');
  for (const [value, name] of [['quiz', 'quiz.pdf'], ['outline', 'outline.pdf'], ['assignment', 'brief.pdf']]) {
    fireEvent.change(type,{target:{value}});
    fireEvent.change(picker,{target:{files:[new File(['%PDF-1.4'],name,{type:'application/pdf'})]}});
  }
  expect(screen.getByText('quiz.pdf')).toBeInTheDocument();
  expect(screen.getByText('outline.pdf')).toBeInTheDocument();
  expect(screen.queryByText('brief.pdf')).not.toBeInTheDocument();
  expect(screen.getByText(/Two PDFs are already attached/)).toBeInTheDocument();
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

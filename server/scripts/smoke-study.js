import 'dotenv/config';

const BASE_URL = (
  process.env.SMOKE_BASE_URL || `http://localhost:${process.env.PORT || 4010}/api`
).replace(/\/$/, '');

// Builds a minimal valid single-page PDF containing selectable study text.
function buildSimplePdf(lines) {
  const escaped = lines.map((l) => l.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'));
  let stream = 'BT\n/F1 12 Tf\n50 750 Td\n16 TL\n';
  for (const line of escaped) {
    stream += `(${line}) Tj T*\n`;
  }
  stream += 'ET';

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

async function reqJson(method, path, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data };
}

function assertStep(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} - ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) throw new Error(`Failed: ${name} ${detail}`);
}

async function main() {
  console.log(`Running SkillSaga Study Library smoke test against ${BASE_URL}\n`);

  const login = await reqJson('POST', '/auth/login', {
    body: { email: 'demo@skillsaga.app', password: process.env.DEMO_PASSWORD || 'SkillSaga123' },
  });
  assertStep('Login demo user', login.ok && Boolean(login.data?.token), `HTTP ${login.status}`);
  const token = login.data.token;

  const pdfBytes = buildSimplePdf([
    'Photosynthesis Notes',
    'Photosynthesis is the process plants use to convert light energy into chemical energy.',
    'It takes place inside chloroplasts containing the green pigment chlorophyll.',
    'The overall equation uses carbon dioxide, water, and sunlight to produce glucose and oxygen.',
    'Stage 1 is the light-dependent reaction in thylakoid membranes, generating ATP and NADPH.',
    'Stage 2 is the Calvin cycle in the stroma, fixing carbon dioxide into glucose.',
  ]);

  const form = new FormData();
  form.append('title', 'Photosynthesis Smoke Notes');
  form.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'photosynthesis.pdf');

  const uploadRes = await fetch(`${BASE_URL}/documents/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const uploadData = await uploadRes.json().catch(() => null);
  const docId = uploadData?.document?.id;
  assertStep(
    'Upload PDF & extract text',
    uploadRes.status === 201 &&
      Boolean(docId) &&
      (uploadData?.document?.extracted_text || '').includes('Photosynthesis'),
    `HTTP ${uploadRes.status}, method=${uploadData?.document?.extraction_method}`
  );

  const edit = await reqJson('PUT', `/documents/${docId}/text`, {
    token,
    body: {
      title: 'Photosynthesis Smoke Notes',
      extracted_text: `${uploadData.document.extracted_text}\nChlorophyll absorbs blue and red light most strongly.`,
    },
  });
  assertStep('Edit extracted text', edit.ok, `HTTP ${edit.status}`);

  const topicsRes = await reqJson('POST', `/documents/${docId}/analyze-topics`, { token });
  const firstTopicId = topicsRes.data?.topics?.[0]?.id;
  assertStep(
    'Identify topics',
    topicsRes.ok && Boolean(firstTopicId),
    `HTTP ${topicsRes.status}, topics=${topicsRes.data?.topics?.length || 0}`
  );

  const explainRes = await reqJson('POST', `/documents/${docId}/explain`, {
    token,
    body: { topicId: firstTopicId, regenerate: false },
  });
  assertStep(
    'Generate grounded explanation',
    explainRes.ok &&
      Boolean(explainRes.data?.explanation?.content?.simpleExplanation) &&
      (explainRes.data?.explanation?.content?.sourcePassages?.length || 0) > 0,
    `HTTP ${explainRes.status}, passages=${explainRes.data?.explanation?.content?.sourcePassages?.length || 0}`
  );

  const visualRes = await reqJson('POST', `/documents/${docId}/visual`, {
    token,
    body: { regenerate: false },
  });
  assertStep(
    'Generate concept map & visual scenes',
    visualRes.ok &&
      (visualRes.data?.visualMap?.nodes?.length || 0) >= 3 &&
      (visualRes.data?.visualMap?.flowchart?.length || 0) >= 2,
    `HTTP ${visualRes.status}, nodes=${visualRes.data?.visualMap?.nodes?.length || 0}`
  );

  const quizRes = await reqJson('POST', `/documents/${docId}/quizzes`, {
    token,
    body: { topicId: firstTopicId, difficulty: 'easy', count: 3 },
  });
  const quizId = quizRes.data?.quiz?.id;
  const qs = quizRes.data?.quiz?.questions || [];
  const leaked = qs.some((q) => 'correctIndex' in q || 'explanation' in q);
  assertStep(
    'Generate quiz (no answer leak)',
    quizRes.status === 201 && Boolean(quizId) && qs.length === 3 && !leaked,
    `HTTP ${quizRes.status}, questions=${qs.length}`
  );

  const submitRes = await reqJson('POST', `/documents/quizzes/${quizId}/submit`, {
    token,
    body: { answers: [0, 0, 0] },
  });
  assertStep(
    'Submit quiz & detect concepts',
    submitRes.ok && typeof submitRes.data?.scorePercent === 'number' && Array.isArray(submitRes.data?.concepts),
    `HTTP ${submitRes.status}, score=${submitRes.data?.scorePercent}%, concepts=${submitRes.data?.concepts?.length || 0}`
  );

  const revRes = await reqJson('POST', `/documents/${docId}/revision`, {
    token,
    body: { regenerate: true },
  });
  assertStep(
    'Generate personalized revision plan',
    revRes.ok && Boolean(revRes.data?.revisionPlan?.summary),
    `HTTP ${revRes.status}`
  );

  const retryRes = await reqJson('POST', `/documents/quizzes/${quizId}/retry`, { token });
  assertStep('Retry quiz', retryRes.status === 201 && Boolean(retryRes.data?.quiz?.id), `HTTP ${retryRes.status}`);

  const dashRes = await reqJson('GET', '/documents/summary/dashboard', { token });
  assertStep(
    'Dashboard summary endpoint',
    dashRes.ok && dashRes.data?.totalDocuments >= 1 && dashRes.data?.completedQuizzes >= 1,
    `HTTP ${dashRes.status}, docs=${dashRes.data?.totalDocuments}, quizzes=${dashRes.data?.completedQuizzes}`
  );

  const delRes = await reqJson('DELETE', `/documents/${docId}`, { token });
  assertStep('Delete study document (cleanup)', delRes.ok && delRes.data?.deleted === true, `HTTP ${delRes.status}`);

  console.log('\nAll Study Library workflow steps passed!');
}

main().catch((err) => {
  console.error('\nStudy smoke test aborted:', err.message);
  process.exit(1);
});

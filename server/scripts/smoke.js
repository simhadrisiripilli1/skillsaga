import 'dotenv/config';

const BASE_URL = (process.env.SMOKE_BASE_URL || `http://localhost:${process.env.PORT || 4000}/api`).replace(/\/$/, '');

async function request(method, path, { token, body } = {}) {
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

function logStep(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} - ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) {
    throw new Error(`Step failed: ${name} ${detail}`);
  }
}

async function run() {
  console.log(`Running SkillSaga smoke test against ${BASE_URL}\n`);

  const health = await request('GET', '/health');
  logStep('Health check', health.ok && health.data?.ok === true, `HTTP ${health.status}`);

  const uniqueEmail = `smoke_${Date.now()}@skillsaga.app`;
  const password = 'SmokeTest123';

  const reg = await request('POST', '/auth/register', {
    body: { name: 'Smoke Tester', email: uniqueEmail, password },
  });
  logStep('Register', reg.status === 201 && Boolean(reg.data?.token), `HTTP ${reg.status}`);
  const token = reg.data.token;

  const sampleRequest =
    'I want to learn Python loops in 1 week, 1 hour a day. I am a beginner.';

  const analyze = await request('POST', '/courses/analyze', {
    token,
    body: { request: sampleRequest, genre: 'cartoon', language: 'en' },
  });
  logStep(
    'Analyze request',
    analyze.ok && Boolean(analyze.data?.profile?.goal),
    `HTTP ${analyze.status}`
  );

  const created = await request('POST', '/courses', {
    token,
    body: { request: sampleRequest, genre: 'cartoon', language: 'en' },
  });
  const courseId = created.data?.course?.id;
  const firstTopicId = created.data?.course?.chapters?.[0]?.topics?.[0]?.id;
  logStep(
    'Create course',
    created.status === 201 && Boolean(courseId) && Boolean(firstTopicId),
    `HTTP ${created.status}`
  );

  const approve = await request('POST', `/courses/${courseId}/approve`, { token });
  logStep(
    'Approve course',
    approve.ok && approve.data?.course?.status === 'active',
    `HTTP ${approve.status}`
  );

  const lesson = await request('POST', `/topics/${firstTopicId}/lesson`, {
    token,
    body: { scope: 'this_topic' },
  });
  logStep(
    'Generate lesson',
    lesson.ok && Boolean(lesson.data?.lesson?.explanation),
    `HTTP ${lesson.status}`
  );

  const practice = await request('POST', `/topics/${firstTopicId}/practice`, { token });
  const attemptId = practice.data?.attemptId;
  const questions = practice.data?.questions || [];
  const leaked = questions.some((q) => 'correctIndex' in q || 'explanation' in q);
  logStep(
    'Generate practice (no answer leak)',
    practice.status === 201 && Boolean(attemptId) && questions.length > 0 && !leaked,
    `HTTP ${practice.status}, questions=${questions.length}`
  );

  const answers = questions.map(() => 0);
  const submit = await request('POST', `/attempts/${attemptId}/submit`, {
    token,
    body: { answers },
  });
  logStep(
    'Submit attempt',
    submit.ok && typeof submit.data?.score === 'number' && typeof submit.data?.mastery === 'number',
    `HTTP ${submit.status}, score=${submit.data?.score}, mastery=${submit.data?.mastery}`
  );

  const progress = await request('GET', `/courses/${courseId}/progress`, { token });
  logStep(
    'Get progress',
    progress.ok && typeof progress.data?.completionPercent === 'number',
    `HTTP ${progress.status}, completion=${progress.data?.completionPercent}%`
  );

  const replan = await request('POST', `/courses/${courseId}/replan`, { token });
  logStep(
    'Replan course',
    replan.ok && Boolean(replan.data?.changeSummary),
    `HTTP ${replan.status}`
  );

  console.log('\nAll smoke test steps passed!');
}

run().catch((err) => {
  console.error('\nSmoke test aborted:', err.message);
  process.exit(1);
});

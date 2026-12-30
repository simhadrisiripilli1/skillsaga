-- SkillSaga PostgreSQL schema
-- Safe to run multiple times (idempotent via CREATE TABLE/INDEX IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  genre text NOT NULL DEFAULT 'cartoon'
    CHECK (genre IN ('cartoon', 'web_series', 'study')),
  language text NOT NULL DEFAULT 'en'
    CHECK (language IN ('en', 'te')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  original_request text NOT NULL,
  profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  genre text NOT NULL DEFAULT 'cartoon'
    CHECK (genre IN ('cartoon', 'web_series', 'study')),
  language text NOT NULL DEFAULT 'en'
    CHECK (language IN ('en', 'te')),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'completed')),
  feasibility jsonb,
  start_date date,
  deadline_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_courses_user_id ON courses(user_id);

CREATE TABLE IF NOT EXISTS chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position int NOT NULL,
  title text NOT NULL,
  guide_character jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_chapters_course_id ON chapters(course_id);

CREATE TABLE IF NOT EXISTS topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position int NOT NULL,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  check_type text NOT NULL DEFAULT 'quiz'
    CHECK (check_type IN ('quiz', 'checklist')),
  character jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_remedial boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_topics_chapter_id ON topics(chapter_id);
CREATE INDEX IF NOT EXISTS idx_topics_course_id ON topics(course_id);

CREATE TABLE IF NOT EXISTS lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  genre text NOT NULL
    CHECK (genre IN ('cartoon', 'web_series', 'study')),
  language text NOT NULL
    CHECK (language IN ('en', 'te')),
  style_key text NOT NULL,
  content jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topic_id, genre, language, style_key)
);

CREATE INDEX IF NOT EXISTS idx_lessons_topic_id ON lessons(topic_id);

CREATE TABLE IF NOT EXISTS attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  difficulty text NOT NULL,
  questions jsonb NOT NULL,
  answers jsonb,
  score numeric,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attempts_user_id ON attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_topic_id ON attempts(topic_id);

CREATE TABLE IF NOT EXISTS topic_progress (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  mastery numeric NOT NULL DEFAULT 0,
  attempts_count int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'learning', 'mastered', 'weak')),
  last_activity timestamptz,
  PRIMARY KEY (user_id, topic_id)
);

CREATE INDEX IF NOT EXISTS idx_topic_progress_user_id ON topic_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_topic_progress_topic_id ON topic_progress(topic_id);

-- ============================================================
-- Study Material Library & Document Learning System
-- ============================================================

CREATE TABLE IF NOT EXISTS study_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  original_filename text NOT NULL,
  file_type text NOT NULL CHECK (file_type IN ('pdf', 'image')),
  mime_type text NOT NULL,
  file_size int NOT NULL,
  page_count int NOT NULL DEFAULT 1,
  extracted_text text NOT NULL DEFAULT '',
  pages jsonb NOT NULL DEFAULT '[]'::jsonb,
  extraction_method text NOT NULL DEFAULT 'pdf-text'
    CHECK (extraction_method IN ('pdf-text', 'gemini-ocr', 'manual')),
  is_unreadable boolean NOT NULL DEFAULT false,
  topics jsonb NOT NULL DEFAULT '[]'::jsonb,
  visual_map jsonb,
  revision_plan jsonb,
  last_accessed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_study_documents_user_id ON study_documents(user_id);

CREATE TABLE IF NOT EXISTS study_explanations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES study_documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id text NOT NULL,
  topic_title text NOT NULL,
  content jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, topic_id)
);

CREATE INDEX IF NOT EXISTS idx_study_explanations_document_id ON study_explanations(document_id);
CREATE INDEX IF NOT EXISTS idx_study_explanations_user_id ON study_explanations(user_id);

CREATE TABLE IF NOT EXISTS study_quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES study_documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id text,
  topic_title text NOT NULL,
  difficulty text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  questions jsonb NOT NULL,
  answers jsonb,
  score numeric,
  correct_count int,
  total_questions int NOT NULL,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_study_quizzes_document_id ON study_quizzes(document_id);
CREATE INDEX IF NOT EXISTS idx_study_quizzes_user_id ON study_quizzes(user_id);

CREATE TABLE IF NOT EXISTS study_concept_stats (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES study_documents(id) ON DELETE CASCADE,
  concept text NOT NULL,
  topic_id text,
  correct_count int NOT NULL DEFAULT 0,
  total_count int NOT NULL DEFAULT 0,
  mastery numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'weak' CHECK (status IN ('weak', 'learning', 'strong')),
  last_tested_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, document_id, concept)
);

CREATE INDEX IF NOT EXISTS idx_study_concept_stats_user_id ON study_concept_stats(user_id);
CREATE INDEX IF NOT EXISTS idx_study_concept_stats_document_id ON study_concept_stats(document_id);

CREATE TABLE IF NOT EXISTS study_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_id uuid REFERENCES study_documents(id) ON DELETE CASCADE,
  action text NOT NULL,
  label text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_study_activity_user_id ON study_activity(user_id);
CREATE INDEX IF NOT EXISTS idx_study_activity_document_id ON study_activity(document_id);

-- Cached cartoon explanation video storyboards (idempotent column additions).
ALTER TABLE topics ADD COLUMN IF NOT EXISTS cartoon_video jsonb;
ALTER TABLE study_documents ADD COLUMN IF NOT EXISTS cartoon_video jsonb;

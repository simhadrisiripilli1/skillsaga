import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, getApiErrorMessage } from '../lib/api.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import {
  Badge,
  Button,
  Card,
  PageSkeleton,
  useToast,
} from '../components/ui/index.js';

const MAX_MB = 15;
const ALLOWED_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];
const ALLOWED_EXTS = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function Library() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  // Upload state
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (typeFilter !== 'all') params.type = typeFilter;
      const res = await api.get('/documents', { params });
      setDocs(res.data.documents || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load study materials.'));
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter]);

  useEffect(() => {
    const t = setTimeout(loadDocs, search ? 260 : 0);
    return () => clearTimeout(t);
  }, [loadDocs, search]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function validateAndPickFile(file) {
    setUploadError('');
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!ALLOWED_TYPES.includes(file.type) || !ALLOWED_EXTS.includes(ext)) {
      setUploadError('Please upload a PDF, JPG, JPEG, PNG, or WebP file.');
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setUploadError(`File is too large. Maximum allowed size is ${MAX_MB} MB.`);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setCustomTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    if (file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl('');
    }
  }

  function clearSelectedFile() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setSelectedFile(null);
    setCustomTitle('');
    setUploadError('');
    setUploadPct(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleUpload() {
    if (!selectedFile) return;
    setUploading(true);
    setUploadError('');
    setUploadPct(0);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (customTitle.trim()) formData.append('title', customTitle.trim());

      const res = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadPct(Math.round((evt.loaded / evt.total) * 100));
          }
        },
      });

      const doc = res.data.document;
      showToast(
        doc.is_unreadable
          ? 'Uploaded — text looked unreadable, please edit or paste it manually.'
          : 'Document uploaded and text extracted!',
        doc.is_unreadable ? 'warning' : 'success'
      );
      clearSelectedFile();
      navigate(`/library/${doc.id}`);
    } catch (err) {
      setUploadError(getApiErrorMessage(err, 'Upload failed. Please try again.'));
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(docId) {
    try {
      await api.delete(`/documents/${docId}`);
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      setConfirmDeleteId(null);
      showToast('Study material deleted.', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not delete document.'));
    }
  }

  return (
    <div className="space-y-8 pb-8">
      <div className="space-y-1.5">
        <Badge tone="accent" icon="📚">
          Study Library
        </Badge>
        <h1 className="text-3xl sm:text-4xl font-bold">Upload &amp; study your materials</h1>
        <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
          Upload PDFs or images (notes, textbook pages, slides) to extract text, generate grounded explanations, concept maps, quizzes, and revision plans.
        </p>
      </div>

      {/* SMART UPLOAD CARD */}
      <Card className="space-y-4">
        <h2 className="text-lg font-bold">Smart document upload</h2>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            validateAndPickFile(e.dataTransfer.files?.[0]);
          }}
          className="p-6 sm:p-8 rounded-xl border-2 border-dashed text-center space-y-3 transition-colors"
          style={{
            borderColor: dragActive ? 'var(--primary)' : 'var(--border)',
            backgroundColor: dragActive ? 'var(--accent-soft)' : 'var(--surface-alt)',
          }}
        >
          <input
            ref={fileInputRef}
            id="study-file-input"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => validateAndPickFile(e.target.files?.[0])}
          />

          {!selectedFile ? (
            <>
              <div className="text-4xl" aria-hidden="true">
                📄
              </div>
              <p className="font-bold text-base">
                Drag and drop a PDF or image here
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Supports PDF, JPG, JPEG, PNG, WebP · Max {MAX_MB} MB · Scanned pages use OCR automatically
              </p>
              <Button
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                Choose file
              </Button>
            </>
          ) : (
            <div className="text-left space-y-4 max-w-xl mx-auto">
              <div className="flex items-start gap-4">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={`Preview of ${selectedFile.name}`}
                    className="w-20 h-20 object-cover rounded-lg border shrink-0"
                    style={{ borderColor: 'var(--border)' }}
                  />
                ) : (
                  <div
                    className="w-16 h-20 rounded-lg border flex items-center justify-center text-2xl shrink-0"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    aria-hidden="true"
                  >
                    📕
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-2">
                  <div>
                    <label htmlFor="upload-title" className="text-xs font-bold block mb-1">
                      Title
                    </label>
                    <input
                      id="upload-title"
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      className="ss-input w-full px-3 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                    {selectedFile.name} · {formatBytes(selectedFile.size)}
                  </p>
                </div>
              </div>

              {uploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-bold">
                    <span>
                      {uploadPct < 100
                        ? `Uploading… ${uploadPct}%`
                        : 'Extracting text & running OCR if needed…'}
                    </span>
                    <span>{uploadPct}%</span>
                  </div>
                  <div
                    className="h-2.5 rounded-full overflow-hidden"
                    style={{ backgroundColor: 'var(--surface)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${uploadPct}%`,
                        backgroundColor: 'var(--primary)',
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Replace file
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={uploading}
                    onClick={clearSelectedFile}
                    style={{ color: 'var(--danger)' }}
                  >
                    Remove
                  </Button>
                </div>
                <Button disabled={uploading} onClick={handleUpload}>
                  {uploading ? 'Processing…' : 'Upload & extract text →'}
                </Button>
              </div>
            </div>
          )}
        </div>

        <ErrorBanner message={uploadError} />
      </Card>

      {/* SEARCH & FILTER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[220px]">
          <label htmlFor="library-search" className="sr-only">
            Search study materials
          </label>
          <input
            id="library-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your uploaded materials…"
            className="ss-input w-full px-3.5 py-2 text-sm"
          />
        </div>

        <div className="flex gap-1.5" role="group" aria-label="Filter by file type">
          {[
            { id: 'all', label: 'All' },
            { id: 'pdf', label: 'PDF' },
            { id: 'image', label: 'Images' },
          ].map((f) => (
            <Button
              key={f.id}
              variant={typeFilter === f.id ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setTypeFilter(f.id)}
              aria-pressed={typeFilter === f.id}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadDocs} />

      {loading ? (
        <PageSkeleton label="Loading library…" />
      ) : docs.length === 0 ? (
        <Card className="py-10 text-center space-y-2">
          <div className="text-4xl" aria-hidden="true">
            🗂️
          </div>
          <p className="font-bold text-base">No study materials found</p>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Upload a PDF or image above to extract text, build concept maps, and practise with quizzes.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {docs.map((doc) => {
            const topicCount = Array.isArray(doc.topics) ? doc.topics.length : 0;
            return (
              <Card key={doc.id} interactive className="flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={doc.file_type === 'pdf' ? 'accent' : 'primary'}>
                        {doc.file_type.toUpperCase()}
                      </Badge>
                      <Badge tone="neutral">
                        {doc.extraction_method === 'gemini-ocr' ? 'OCR' : 'PDF text'}
                      </Badge>
                      {doc.is_unreadable && (
                        <Badge tone="warning">Needs text edit</Badge>
                      )}
                    </div>
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {doc.page_count} {doc.page_count === 1 ? 'page' : 'pages'}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold leading-snug">{doc.title}</h3>
                  <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                    {doc.original_filename} · {formatBytes(doc.file_size)}
                  </p>

                  <div className="flex flex-wrap gap-3 text-xs font-semibold pt-1" style={{ color: 'var(--text-muted)' }}>
                    <span>Topics: {topicCount}</span>
                    <span>Explanations: {doc.explanations_count}</span>
                    <span>Quizzes: {doc.quizzes_count}</span>
                    {doc.weak_concepts_count > 0 && (
                      <span style={{ color: 'var(--warning)' }}>
                        Weak: {doc.weak_concepts_count}
                      </span>
                    )}
                  </div>
                </div>

                {confirmDeleteId === doc.id ? (
                  <div
                    className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs"
                    style={{
                      backgroundColor: 'var(--danger-bg)',
                      borderColor: 'var(--danger)',
                      color: 'var(--danger)',
                    }}
                  >
                    <span className="font-bold">Delete this document and its quizzes?</span>
                    <div className="flex gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => setConfirmDeleteId(null)}>
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        style={{ backgroundColor: 'var(--danger)', color: '#fff' }}
                        onClick={() => handleDelete(doc.id)}
                      >
                        Confirm delete
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/library/${doc.id}`} className="flex-1">
                      <Button className="w-full">Open workspace →</Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDeleteId(doc.id)}
                      style={{ color: 'var(--danger)' }}
                    >
                      Delete
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

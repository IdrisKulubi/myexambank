"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  ImagePlus,
  LogIn,
  Plus,
  UploadCloud,
  X,
} from "lucide-react";
import { useSession } from "@/lib/auth-client";
import { ApiError, formatBytes, type Paper, type PaperStatus } from "@/lib/api-client";
import {
  DOC_TYPES,
  MAX_FILE_BYTES,
  MAX_PAGES,
  MONTHS,
  docTypeOf,
  isImage,
  preparePage,
  submitUpload,
  type Page,
} from "@/lib/upload";
import LogoLoader from "@/components/common/LogoLoader";

const KINDS: { value: Paper["kind"]; label: string }[] = [
  { value: "exam", label: "Exam" },
  { value: "cat", label: "CAT" },
  { value: "other", label: "Other" },
];
const THIS_YEAR = new Date().getFullYear();

const card = "rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-sm sm:p-6";
const label = "block text-sm font-medium text-gray-700";
const input =
  "mt-1.5 block w-full rounded-lg border border-gray-300 px-3.5 py-2.5 text-[15px] text-gray-900 placeholder:text-gray-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-gray-50";

type Phase = "edit" | "sending" | "done";

/**
 * Upload a past paper: one PDF / Word file, or photos of the pages (joined into one PDF
 * on the server), plus the details search needs. Student uploads wait for admin review.
 */
export default function UploadForm() {
  const { data: session, isPending } = useSession();

  const [file, setFile] = useState<{ file: File; contentType: string } | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [kind, setKind] = useState<Paper["kind"]>("exam");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [phase, setPhase] = useState<Phase>("edit");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<PaperStatus>("pending");
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  // Free page previews when they go away.
  const pagesRef = useRef(pages);
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);
  useEffect(() => () => pagesRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl)), []);

  if (isPending) {
    return (
      <div className="flex justify-center py-24">
        <LogoLoader size={56} />
      </div>
    );
  }

  if (!session) {
    return (
      <div className={`${card} text-center`}>
        <UploadCloud className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
        <h2 className="mt-3 font-montserrat text-xl font-semibold text-black">Sign in to upload</h2>
        <p className="mx-auto mt-2 max-w-md text-gray-600">
          Share exams and CATs you have so every student in your course can find them. It&apos;s free with your
          Google or Apple account.
        </p>
        <Link
          href="/sign-in?redirect=%2Fupload"
          className="button mt-5 inline-flex items-center gap-2 px-6 py-3 font-montserrat font-semibold text-white"
        >
          <LogIn className="h-5 w-5" aria-hidden="true" />
          Sign in
        </Link>
      </div>
    );
  }

  const yearNum = Number(year);
  const codeOk = code.trim().length >= 2;
  const nameOk = name.trim().length >= 1;
  const yearOk = /^\d{4}$/.test(year) && yearNum >= 1950 && yearNum <= THIS_YEAR + 1;
  const hasSource = !!file || pages.length > 0;
  const sending = phase === "sending";
  const canSubmit = hasSource && codeOk && nameOk && yearOk && !preparing && phase === "edit";
  const touch = (k: string) => setTouched((t) => (t[k] ? t : { ...t, [k]: true }));

  function clearPages() {
    pages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPages([]);
  }

  async function addFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (!files.length) return;
    setError(null);

    const doc = files.find((f) => docTypeOf(f));
    if (doc) {
      if (files.length > 1) {
        setError("Upload one PDF or Word file at a time, or photos of the pages.");
        return;
      }
      if (doc.size > MAX_FILE_BYTES) {
        setError("That file is too large. Files can be up to 30 MB.");
        return;
      }
      clearPages();
      setFile({ file: doc, contentType: docTypeOf(doc)! });
      return;
    }

    const images = files.filter(isImage);
    if (images.length !== files.length) {
      setError("Upload a PDF, a Word document, or photos (JPG or PNG).");
      return;
    }
    const room = MAX_PAGES - pages.length;
    if (room <= 0) {
      setError(`You can add up to ${MAX_PAGES} pages.`);
      return;
    }
    setFile(null);
    setPreparing(true);
    try {
      const prepared: Page[] = [];
      for (const img of images.slice(0, room)) prepared.push(await preparePage(img));
      setPages((p) => [...p, ...prepared]);
      if (images.length > room) setError(`Only the first ${room} photos were added (max ${MAX_PAGES} pages).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that photo.");
    } finally {
      setPreparing(false);
    }
  }

  function removePage(id: string) {
    setPages((ps) => {
      const p = ps.find((x) => x.id === id);
      if (p) URL.revokeObjectURL(p.previewUrl);
      return ps.filter((x) => x.id !== id);
    });
  }

  function movePage(i: number, by: -1 | 1) {
    setPages((ps) => {
      const j = i + by;
      if (j < 0 || j >= ps.length) return ps;
      const next = [...ps];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (!sending) void addFiles(e.dataTransfer.files);
  }

  function reset() {
    setFile(null);
    clearPages();
    setCode("");
    setName("");
    setYear("");
    setMonth("");
    setKind("exam");
    setTouched({});
    setError(null);
    setProgress(0);
    setPhase("edit");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ code: true, name: true, year: true });
    if (!canSubmit) return;
    setPhase("sending");
    setError(null);
    try {
      const res = await submitUpload(
        file ? file : { pages },
        { courseCode: code.trim(), courseName: name.trim(), year: yearNum, month: month || null, kind },
        setProgress,
      );
      setProgress(1);
      setResult(res.status);
      setPhase("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setPhase("edit");
      setProgress(0);
      setError(
        err instanceof ApiError || err instanceof Error ? err.message : "Couldn't upload. Please try again.",
      );
    }
  }

  if (phase === "done") {
    const published = result === "approved";
    return (
      <div className={`${card} text-center`} role="status">
        {published ? (
          <CheckCircle2 className="mx-auto h-14 w-14 text-green-600" aria-hidden="true" />
        ) : (
          <Clock className="mx-auto h-14 w-14 text-primary" aria-hidden="true" />
        )}
        <h2 className="mt-4 font-montserrat text-2xl font-semibold text-black">
          {published ? "Published" : "Thanks for sharing!"}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-gray-600">
          {published
            ? "It's in search for everyone now."
            : "Your paper is waiting for review. Once it's approved, every student can find it in search."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/uploads"
            className="button inline-flex items-center px-5 py-2.5 font-montserrat font-semibold text-white"
          >
            See my uploads
          </Link>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg border border-gray-300 px-5 py-2.5 font-montserrat font-semibold text-gray-800 hover:border-primary hover:text-primary"
          >
            Upload another
          </button>
        </div>
      </div>
    );
  }

  const fieldError = (k: string, ok: boolean, msg: string) =>
    touched[k] && !ok ? (
      <p className="mt-1.5 text-sm text-red-700" role="alert">
        {msg}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {/* 1. The paper */}
      <section className={card} aria-labelledby="paper-heading">
        <h2 id="paper-heading" className="font-montserrat text-lg font-semibold text-black">
          Paper
        </h2>
        <p className="mt-1 text-sm text-gray-600">A PDF or Word file, or clear photos of each page.</p>

        <input
          ref={fileInput}
          id="upload-file"
          type="file"
          accept={`${Object.keys(DOC_TYPES).join(",")},.pdf,.doc,.docx`}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={photoInput}
          id="upload-photos"
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {file ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-gray-200 p-3">
            <FileText className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-gray-900">{file.file.name}</p>
              <p className="text-sm text-gray-500">
                {DOC_TYPES[file.contentType]} · {formatBytes(file.file.size)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFile(null)}
              disabled={sending}
              className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            >
              <X className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only">Remove file</span>
            </button>
          </div>
        ) : pages.length ? (
          <>
            <ol className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
              {pages.map((p, i) => (
                <li key={p.id} className="group relative aspect-[3/4] overflow-hidden rounded-lg bg-gray-100">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
                  <img src={p.previewUrl} alt={`Page ${i + 1}`} className="h-full w-full object-cover" />
                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">
                    {i + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePage(p.id)}
                    disabled={sending}
                    className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only">Remove page {i + 1}</span>
                  </button>
                  <div className="absolute bottom-1.5 right-1.5 flex gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => movePage(i, -1)}
                      disabled={i === 0 || sending}
                      className="rounded-full bg-black/60 p-1 text-white hover:bg-black/80 disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">Move page {i + 1} earlier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => movePage(i, 1)}
                      disabled={i === pages.length - 1 || sending}
                      className="rounded-full bg-black/60 p-1 text-white hover:bg-black/80 disabled:opacity-30"
                    >
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">Move page {i + 1} later</span>
                    </button>
                  </div>
                </li>
              ))}
              {pages.length < MAX_PAGES && (
                <li>
                  <button
                    type="button"
                    onClick={() => photoInput.current?.click()}
                    disabled={sending || preparing}
                    className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-primary/40 bg-primary/5 text-sm font-medium text-primary hover:bg-primary/10"
                  >
                    {preparing ? <LogoLoader size={28} label="Preparing photos" /> : <Plus className="h-6 w-6" aria-hidden="true" />}
                    Add page
                  </button>
                </li>
              )}
            </ol>
            <p className="mt-3 text-sm text-gray-500">
              {pages.length} {pages.length === 1 ? "page" : "pages"}, joined into one PDF in this order. Use the
              arrows to reorder.
            </p>
          </>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`mt-4 flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              dragging ? "border-primary bg-primary/5" : "border-gray-300"
            }`}
          >
            {preparing ? (
              <LogoLoader size={44} label="Preparing photos" />
            ) : (
              <UploadCloud className="h-10 w-10 text-primary" aria-hidden="true" />
            )}
            <p className="mt-3 font-medium text-gray-900">Drag a file or photos here</p>
            <p className="mt-1 text-sm text-gray-500">PDF or Word up to 30 MB, or up to {MAX_PAGES} photos</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-primary px-4 py-2.5 font-montserrat text-sm font-semibold text-primary hover:bg-primary hover:text-white"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                Choose PDF or Word file
              </button>
              <button
                type="button"
                onClick={() => photoInput.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-primary px-4 py-2.5 font-montserrat text-sm font-semibold text-primary hover:bg-primary hover:text-white"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Choose photos
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2. Details for search */}
      <section className={card} aria-labelledby="details-heading">
        <h2 id="details-heading" className="font-montserrat text-lg font-semibold text-black">
          Details
        </h2>
        <p className="mt-1 text-sm text-gray-600">This is how other students will find it in search.</p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="upload-code" className={label}>
              Course code
            </label>
            <input
              id="upload-code"
              className={input}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onBlur={() => touch("code")}
              placeholder="BBT 2104"
              autoComplete="off"
              maxLength={30}
              disabled={sending}
              aria-invalid={touched.code && !codeOk}
            />
            {fieldError("code", codeOk, "Enter the course code, like BBT 2104.")}
          </div>
          <div>
            <label htmlFor="upload-name" className={label}>
              Exam or CAT name
            </label>
            <input
              id="upload-name"
              className={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => touch("name")}
              placeholder="Integral Calculus"
              maxLength={200}
              disabled={sending}
              aria-invalid={touched.name && !nameOk}
            />
            {fieldError("name", nameOk, "Enter the exam or CAT name.")}
          </div>
          <div>
            <label htmlFor="upload-year" className={label}>
              Year
            </label>
            <input
              id="upload-year"
              className={input}
              value={year}
              onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
              onBlur={() => touch("year")}
              placeholder={String(THIS_YEAR - 1)}
              inputMode="numeric"
              disabled={sending}
              aria-invalid={touched.year && !yearOk}
            />
            {fieldError("year", yearOk, `Enter the year it was sat, like ${THIS_YEAR - 1}.`)}
          </div>
          <div>
            <label htmlFor="upload-month" className={label}>
              Month <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <select
              id="upload-month"
              className={input}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              disabled={sending}
            >
              <option value="">Not sure</option>
              {MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset className="mt-5">
          <legend className={label}>Type</legend>
          <div className="mt-1.5 inline-flex rounded-lg bg-gray-100 p-1" role="radiogroup">
            {KINDS.map((k) => (
              <label
                key={k.value}
                className={`cursor-pointer rounded-md px-5 py-1.5 text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${
                  kind === k.value ? "bg-white text-black shadow-sm" : "text-gray-600 hover:text-black"
                }`}
              >
                <input
                  type="radio"
                  name="upload-kind"
                  value={k.value}
                  checked={kind === k.value}
                  onChange={() => setKind(k.value)}
                  disabled={sending}
                  className="sr-only"
                />
                {k.label}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-500">
          Uploads are checked by the MyExamHub team before they appear in search.
        </p>
        <button
          type="submit"
          disabled={!canSubmit}
          className="button inline-flex shrink-0 items-center justify-center gap-2 px-6 py-3 font-montserrat text-base font-semibold text-white disabled:opacity-50"
        >
          <UploadCloud className="h-5 w-5" aria-hidden="true" />
          {sending ? "Uploading…" : "Upload paper"}
        </button>
      </div>

      {sending && (
        <div role="status" aria-live="polite">
          <div className="h-2 overflow-hidden rounded-full bg-gray-200">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-gray-600">
            {progress < 0.95
              ? `Uploading… ${Math.round(progress * 100)}%`
              : pages.length
                ? "Putting your pages together…"
                : "Finishing up…"}
          </p>
        </div>
      )}
    </form>
  );
}

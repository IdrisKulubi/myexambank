export default function AdminPageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-8">
      <h1 className="font-montserrat text-3xl font-semibold tracking-tight text-black sm:text-4xl">{title}</h1>
      <p className="mt-2 font-montserrat text-gray-600">{subtitle}</p>
    </div>
  );
}

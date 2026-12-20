type Option = { id: string; name: string };

/** Plain GET form, so filtered views are bookmarkable and work without scripts. */
export function CertificateFilters({
  values,
  labs,
  programmes,
  professors,
  fixedStatus,
}: {
  values: Record<string, string | undefined>;
  labs: Option[];
  programmes: Option[];
  professors: Option[];
  fixedStatus?: boolean;
}) {
  const select = (name: string, label: string, options: Option[]) => (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <select className="input" id={name} name={name} defaultValue={values[name] ?? ""}>
        <option value="">All</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <form className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <label className="label" htmlFor="q">
          Search name or ID
        </label>
        <input className="input" id="q" name="q" defaultValue={values.q ?? ""} />
      </div>
      {select("labId", "Laboratory", labs)}
      {select("programmeId", "Programme", programmes)}
      {!fixedStatus &&
        select(
          "status",
          "Status",
          ["ISSUED", "REVOKED", "PENDING", "FAILED"].map((s) => ({ id: s, name: s.charAt(0) + s.slice(1).toLowerCase() })),
        )}
      {professors.length > 0 && select("issuedById", "Issued by", professors)}
      <div>
        <label className="label" htmlFor="from">
          Issued from
        </label>
        <input className="input" type="date" id="from" name="from" defaultValue={values.from ?? ""} />
      </div>
      <div>
        <label className="label" htmlFor="to">
          Issued to
        </label>
        <input className="input" type="date" id="to" name="to" defaultValue={values.to ?? ""} />
      </div>
      <div className="flex items-end">
        <button className="btn w-full">Apply filters</button>
      </div>
    </form>
  );
}

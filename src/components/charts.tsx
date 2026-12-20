"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function BarCard({ title, data, horizontal }: { title: string; data: { name: string; value: number }[]; horizontal?: boolean }) {
  const hasData = data.some((d) => d.value > 0);
  return (
    <figure className="card">
      <figcaption>
        <h3 className="mb-3">{title}</h3>
      </figcaption>
      {!hasData ? (
        <p className="py-10 text-center text-ink-muted">No certificates issued yet.</p>
      ) : (
        <>
          <div className="h-56" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} accessibilityLayer={false} style={{ fontSize: 13 }}>
                <CartesianGrid stroke="#e4e1da" vertical={Boolean(horizontal)} horizontal={!horizontal} />
                {horizontal ? <XAxis type="number" allowDecimals={false} /> : <XAxis dataKey="name" />}
                {horizontal ? <YAxis type="category" dataKey="name" width={130} /> : <YAxis allowDecimals={false} width={32} />}
                <Tooltip />
                <Bar dataKey="value" name="Certificates" fill="#c2461a" radius={4} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="sr-only">
            <caption>{title}</caption>
            <tbody>
              {data.map((d) => (
                <tr key={d.name}>
                  <th scope="row">{d.name}</th>
                  <td>{d.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </figure>
  );
}

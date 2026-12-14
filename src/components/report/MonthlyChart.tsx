"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/**
 * Posts per month (or per day of week). Conventional bar chart: one series,
 * ink bars on white, light gridlines, exact values on hover and in the table
 * that follows for screen readers.
 */
export function CountChart({ data, label, unit }: { data: Array<{ name: string; value: number }>; label: string; unit: string }) {
  return (
    <figure className="m-0">
      <div className="h-56 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke="#e3e7ec" />
            <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: "#0f1419" }} tick={{ fill: "#46505c", fontSize: 13 }} interval={0} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#46505c", fontSize: 13 }} width={44} />
            <Tooltip
              cursor={{ fill: "#f3f5f8" }}
              contentStyle={{ border: "2px solid #0f1419", borderRadius: 2, fontSize: 14 }}
              formatter={(v) => [`${v} ${unit}`, ""]}
              separator=""
            />
            <Bar dataKey="value" fill="#0f1419" maxBarSize={36} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 text-[0.95rem] text-muted">{label}</figcaption>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.name}>
              <th scope="row">{d.name}</th>
              <td>
                {d.value} {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

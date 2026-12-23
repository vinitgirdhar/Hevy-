/** Values for <input type="date"> / <input type="time">, in the phone's own time zone. */
const pad = (n: number) => String(n).padStart(2, '0')

export const toDateInput = (t: number): string => {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const toTimeInput = (t: number): string => {
  const d = new Date(t)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
/** Combine date + time inputs, keeping the original seconds so an untouched time stays exact. */
export function fromInputs(date: string, time: string, seconds: number): number {
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return new Date(y, m - 1, d, h, min, seconds).getTime()
}

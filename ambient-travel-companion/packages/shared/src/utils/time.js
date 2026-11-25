export function formatDuration(ms) {
    const totalMinutes = Math.round(ms / 60000);
    if (totalMinutes < 60)
        return `${totalMinutes}m`;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}
export function addMinutes(date, minutes) {
    const d = typeof date === 'string' ? new Date(date) : new Date(date.getTime());
    d.setMinutes(d.getMinutes() + minutes);
    return d;
}
export function diffMinutes(a, b) {
    const dateA = typeof a === 'string' ? new Date(a) : a;
    const dateB = typeof b === 'string' ? new Date(b) : b;
    return (dateA.getTime() - dateB.getTime()) / 60000;
}
export function isWithinWindow(date, windowMs) {
    const d = typeof date === 'string' ? new Date(date) : date;
    return Math.abs(Date.now() - d.getTime()) <= windowMs;
}
export function toUnixMs(date) {
    return typeof date === 'string' ? new Date(date).getTime() : date.getTime();
}
export function fromUnixMs(ms) {
    return new Date(ms);
}
//# sourceMappingURL=time.js.map
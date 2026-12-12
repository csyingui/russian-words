/* Media elements, including Safari, seek into cached MP3s with byte ranges. */
async function mediaRangeResponse(request, response) {
  const range = request.headers.get("Range");
  if (!range || response.status !== 200) return response;

  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  if (!match || (!match[1] && !match[2])) return response;

  const file = await response.blob();
  const size = file.size;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  const headers = {
    "Accept-Ranges": "bytes",
    "Content-Type": response.headers.get("Content-Type") || "audio/mpeg",
  };
  if (start >= size || end < start) {
    return new Response(null, {
      status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` },
    });
  }
  return new Response(file.slice(start, end + 1), {
    status: 206,
    headers: {
      ...headers,
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(end - start + 1),
    },
  });
}

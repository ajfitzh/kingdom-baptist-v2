import { getSermons, sermonDetails, Sermon } from '@/lib/baserow';
import { youtubeEmbedUrl, youtubeVideoId, youtubeWatchUrl } from '@/lib/youtube-metadata.mjs';

function sermonWatchUrl(videoUrl?: string | null) {
  const id = youtubeVideoId(videoUrl);
  return id ? youtubeWatchUrl(id) : null;
}

export const dynamic = 'force-dynamic';

export default async function MediaPage() {
  let sermons: Sermon[] = [];

  try {
    sermons = await getSermons();
  } catch (e) {
    console.error("Failed to fetch sermons", e);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <section className="bg-slate-900 text-white py-20 px-4 text-center">
        <h1 className="text-4xl font-bold mb-4">Sermon Archive</h1>
        <p className="text-slate-300">Catch up on past messages.</p>
      </section>

      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {sermons.map((sermon) => {
            const videoId = youtubeVideoId(sermon.Video_URL);
            const watchUrl = sermonWatchUrl(sermon.Video_URL);
            const embedUrl = youtubeEmbedUrl(sermon.Video_URL);

            return (
              <div key={sermon.id} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
                <div className="aspect-video bg-slate-100">
                  {embedUrl ? (
                    <iframe
                      src={embedUrl}
                      title={sermon.Title}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : watchUrl && videoId ? (
                    <a
                      href={watchUrl}
                      target="_blank"
                      rel="noopener"
                      aria-label={`Watch ${sermon.Title} on YouTube`}
                      className="block w-full h-full"
                    >
                      <img
                        src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      No Video Available
                    </div>
                  )}
                </div>

                <div className="p-6 flex-1 flex flex-col">
                  {sermon.Series && (
                    <div className="text-xs font-bold uppercase tracking-wide text-blue-600 mb-2">{sermon.Series}</div>
                  )}
                  <h3 className="text-lg font-bold text-slate-900 mb-2 line-clamp-2">
                    {watchUrl ? (
                      <a
                        href={watchUrl}
                        target="_blank"
                        rel="noopener"
                        className="hover:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                      >
                        {sermon.Title}
                      </a>
                    ) : (
                      sermon.Title
                    )}
                  </h3>
                  {sermon.Kind === "livestream" && (
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">Livestream</p>
                  )}
                  <div className="mt-auto pt-4 border-t border-slate-100 text-sm text-slate-500">
                    {sermonDetails(sermon)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {sermons.length === 0 && (
          <div className="text-center py-20 text-slate-500">
            No sermons have been posted yet.
          </div>
        )}
      </div>
    </div>
  );
}
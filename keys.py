"""Pure keying + classification helpers for Loose Ends.

The Safari quirk that drives all of this: a napped ("suspended") tab returns
`missing value` for its URL but keeps its title. So every tab gets BOTH a
url-hash (when a URL exists) and a title-hash, and note/verdict lookup tries
the url-hash first, then falls back to the title-hash. When a napped tab wakes
and a URL appears, the stored row is backfilled so the note is never orphaned.

No third-party imports — stdlib only, by spec.
"""

import hashlib
from urllib.parse import urlparse, parse_qs

MISSING = "missing value"


def _norm_text(s):
    return (s or "").strip().lower()


def is_missing_url(url):
    """True when Safari gave us nothing usable (napped tab, blank, sentinel)."""
    u = (url or "").strip()
    return u == "" or u.lower() == MISSING


def normalize_url(url):
    """Canonicalize a URL for hashing. Returns None if there's no real URL.

    Keeps the query string (search pages ARE the intent) but drops the
    fragment and any trailing slash, and lowercases scheme+host so that
    http://Example.com/ and https://example.com hash the same-ish. We keep
    the scheme distinction minimal on purpose — over-normalizing merges
    genuinely different pages.
    """
    if is_missing_url(url):
        return None
    u = url.strip()
    try:
        p = urlparse(u)
        scheme = (p.scheme or "http").lower()
        netloc = p.netloc.lower()
        path = p.path.rstrip("/")
        norm = f"{scheme}://{netloc}{path}"
        if p.query:
            norm += "?" + p.query
        return norm
    except Exception:
        return u


def _sha(s):
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def url_hash(url):
    n = normalize_url(url)
    return _sha(n) if n else None


def title_hash(title):
    t = _norm_text(title)
    return _sha(t) if t else None


def tab_key(url, title):
    """(primary_key, url_hash, title_hash).

    primary_key prefers the url-hash and falls back to the title-hash, so a
    tab is identifiable even while Safari has it napped.
    """
    uh = url_hash(url)
    th = title_hash(title)
    return (uh or th, uh, th)


# ---------------------------------------------------------------------------
# domain / classification helpers
# ---------------------------------------------------------------------------

# second-level public suffixes we want to see through (naive but covers the
# common cases; a full PSL is overkill for a local triage tool)
_TWO_PART_TLDS = {
    "co.uk", "org.uk", "ac.uk", "com.au", "com.br", "co.jp", "co.nz",
    "co.in", "com.mx",
}


def host_of(url):
    if is_missing_url(url):
        return None
    try:
        host = urlparse(url.strip()).netloc.lower()
    except Exception:
        return None
    if not host:
        return None
    # strip port and userinfo
    host = host.split("@")[-1].split(":")[0]
    return host or None


def registered_domain(url):
    """Best-effort registrable domain, e.g. www.rhythm-heaven.fandom.com ->
    fandom.com. Localhost stays localhost."""
    host = host_of(url)
    if not host:
        return None
    if host in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
        return "localhost"
    if host.startswith("www."):
        host = host[4:]
    labels = host.split(".")
    if len(labels) <= 2:
        return host
    last_two = ".".join(labels[-2:])
    if last_two in _TWO_PART_TLDS and len(labels) >= 3:
        return ".".join(labels[-3:])
    return last_two


def localhost_port(url):
    """Return the port string for a localhost URL, else None."""
    host = host_of(url)
    if host not in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
        return None
    try:
        p = urlparse(url.strip())
        return str(p.port) if p.port else "80"
    except Exception:
        return "80"


# Known "ambient homepage" surfaces — being here is not an intent, it's just
# where a tab idles. (host, path-prefixes-that-count-as-home) -> label
_HOMEPAGES = [
    ("mail.google.com", ("/mail", "/mail/u/0", "/mail/u/0/"), "Gmail"),
    ("gmail.com", ("", "/"), "Gmail"),
    ("x.com", ("", "/", "/home"), "X"),
    ("twitter.com", ("", "/", "/home"), "X"),
    ("youtube.com", ("", "/", "/feed/subscriptions", "/feed/you"), "YouTube"),
    ("www.youtube.com", ("", "/", "/feed/subscriptions"), "YouTube"),
    ("reddit.com", ("", "/"), "Reddit"),
    ("www.reddit.com", ("", "/"), "Reddit"),
    ("news.ycombinator.com", ("", "/", "/news"), "Hacker News"),
    ("github.com", ("", "/"), "GitHub"),
    ("facebook.com", ("", "/"), "Facebook"),
    ("www.facebook.com", ("", "/"), "Facebook"),
    ("linkedin.com", ("", "/", "/feed", "/feed/"), "LinkedIn"),
    ("www.linkedin.com", ("", "/", "/feed", "/feed/"), "LinkedIn"),
]


def homepage_label(url):
    """If this URL is an ambient homepage, return its label, else None."""
    host = host_of(url)
    if not host:
        return None
    try:
        path = urlparse(url.strip()).path.rstrip("/")
    except Exception:
        path = ""
    for h, prefixes, label in _HOMEPAGES:
        if host == h and path in prefixes:
            return label
    return None


# Search surfaces: the query the user typed is the strongest intent signal we
# have. host -> query-param name.
_SEARCH_PARAMS = {
    "google.com": "q", "www.google.com": "q",
    "bing.com": "q", "www.bing.com": "q",
    "duckduckgo.com": "q",
    "search.brave.com": "q",
    "youtube.com": "search_query", "www.youtube.com": "search_query",
    "ebay.com": "_nkw", "www.ebay.com": "_nkw",
    "amazon.com": "k", "www.amazon.com": "k",
    "etsy.com": "q", "www.etsy.com": "q",
    "reddit.com": "q", "www.reddit.com": "q",
}


def search_query(url):
    """Return the typed search query for a known search URL, else None."""
    host = host_of(url)
    if not host or host not in _SEARCH_PARAMS:
        return None
    try:
        qs = parse_qs(urlparse(url.strip()).query)
    except Exception:
        return None
    vals = qs.get(_SEARCH_PARAMS[host])
    if not vals:
        return None
    q = vals[0].strip()
    return q or None


# Media / watch surfaces — a video page is an intent of its own ("watch this"),
# not a topic loose end, so it's set aside like a homepage. (host, path-prefixes
# that mean "a video"; None = any non-root path is a video) -> label
_MEDIA = [
    ("youtube.com", ("/watch", "/shorts", "/live", "/embed"), "YouTube"),
    ("www.youtube.com", ("/watch", "/shorts", "/live", "/embed"), "YouTube"),
    ("m.youtube.com", ("/watch", "/shorts", "/live"), "YouTube"),
    ("youtu.be", None, "YouTube"),
]


def media_label(url):
    """If this URL is a video/watch page, return its label, else None."""
    host = host_of(url)
    if not host:
        return None
    try:
        path = urlparse(url.strip()).path
    except Exception:
        return None
    for h, prefixes, label in _MEDIA:
        if host != h:
            continue
        if prefixes is None:
            return label if path.strip("/") else None
        if any(path.startswith(p) for p in prefixes):
            return label
    return None


# Universal, honest categories (spec: Dev, Shopping, Entertainment, Reading,
# Events, Job Stuff, Social, Uncategorized). Substring match on host.
_CATEGORY_RULES = [
    ("Dev", ("github.com", "gitlab.com", "stackoverflow.com", "stackexchange.com",
             "developer.", "docs.", "npmjs.com", "pypi.org", "readthedocs",
             "localhost", "127.0.0.1", "mdn", "codepen.io", "vercel.com",
             "netlify.com", "huggingface.co")),
    ("Job Stuff", ("indeed.com", "greenhouse.io", "lever.co", "ashbyhq.com",
                   "workday.com", "glassdoor.com", "linkedin.com/jobs",
                   "wellfound.com", "angel.co")),
    ("Shopping", ("amazon.", "ebay.", "etsy.", "aliexpress.", "mercari.",
                  "walmart.", "target.com", "bestbuy.com", "shop", "depop.com",
                  "poshmark.com")),
    ("Entertainment", ("youtube.com", "youtu.be", "netflix.com", "twitch.tv",
                       "hulu.com", "disneyplus.com", "spotify.com", "soundcloud",
                       "crunchyroll.com", "fandom.com")),
    ("Events", ("eventbrite.", "meetup.com", "ticketmaster.", "dice.fm",
                "calendar.google.com", "lu.ma", "partiful.com")),
    ("Social", ("x.com", "twitter.com", "reddit.com", "instagram.com",
                "facebook.com", "tiktok.com", "mastodon", "bsky.app",
                "threads.net", "discord.com")),
    ("Reading", ("medium.com", "substack.com", "nytimes.com", "washingtonpost",
                 "wikipedia.org", "theverge.com", "arstechnica.com", "blog",
                 "news.ycombinator.com", "goodreads.com")),
]


def classify_category(url):
    host = host_of(url)
    if not host:
        return "Uncategorized"
    hostpath = host
    try:
        hostpath = host + urlparse(url.strip()).path.lower()
    except Exception:
        pass
    for label, needles in _CATEGORY_RULES:
        for n in needles:
            if n in hostpath:
                return label
    return "Uncategorized"

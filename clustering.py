"""Topic clustering — window-blind, no AI, deterministic.

The spine of Loose Ends. Priority order, straight from the spec:

  1. Repeated-rare-phrase seeds. n-grams (1-3 words, stopwords stripped)
     that appear in >=2 tab titles but stay rare across the whole set become
     cluster seeds. A user-typed search query is folded into that tab's tokens
     because it's the strongest intent signal we have.
  2. Shared domain, as the fallback layer for whatever seeding didn't claim.
  3. Leftovers -> honest "Unclustered".

Window co-location is NEVER a signal. Two tabs in the same window are no more
related than two tabs in different windows — a window is just where a tangent
happened to land.

Greedy assignment prefers longer phrases first (a 3-word phrase is a stronger
topic than either of its constituent words), then higher document frequency.
That naturally stops "rhythm heaven" from being shadowed by bare "rhythm".
"""

import re

from keys import registered_domain, search_query

# English stopwords + web/browser junk that would otherwise seed noise clusters.
STOPWORDS = {
    "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for",
    "with", "at", "by", "from", "up", "about", "into", "over", "after",
    "is", "are", "was", "were", "be", "been", "being", "am", "do", "does",
    "did", "how", "what", "why", "when", "where", "who", "which", "this",
    "that", "these", "those", "it", "its", "as", "if", "then", "than", "so",
    "no", "not", "you", "your", "my", "me", "we", "our", "us", "i",
    # web/browser chrome that shows up in titles
    "home", "search", "google", "youtube", "www", "com", "http", "https",
    "page", "results", "result", "official", "site", "web", "online", "new",
    "watch", "video", "videos", "wiki", "wikipedia", "amazon", "ebay", "etsy",
    "reddit", "twitter", "log", "sign", "login", "buy", "shop", "free",
}


def tokenize(text):
    """Lowercase word tokens, stopwords and 1-char tokens dropped."""
    words = re.findall(r"[a-z0-9]+", (text or "").lower())
    return [w for w in words if len(w) > 1 and w not in STOPWORDS]


def _ngrams(tokens, nmax=3):
    grams = set()
    n = len(tokens)
    for size in range(1, nmax + 1):
        for i in range(n - size + 1):
            grams.add(" ".join(tokens[i:i + size]))
    return grams


def _tab_tokens(tab):
    """Tokens for a tab: title tokens, plus the typed search query prepended
    (the query is intent the user stated in their own words)."""
    tokens = []
    q = search_query(tab.get("url", ""))
    if q:
        tokens.extend(tokenize(q))
    tokens.extend(tokenize(tab.get("title", "")))
    return tokens


def cluster_tabs(tabs, min_df=2, splits=None):
    """Cluster tabs by topic.

    tabs: list of dicts, each with at least 'key', 'title', 'url'.
    splits: iterable of (seed_label, tab_key) pairs the user has split apart;
            those tabs are barred from that seed's cluster and fall through to
            the domain/unclustered layers.

    Returns (clusters, unclustered_keys) where each cluster is:
        {"id", "label", "kind": "seed"|"domain", "tab_keys": [...]}
    Order is deterministic (sorted), so the UI doesn't jump around on refresh.
    """
    splits = set(splits or ())
    total = len(tabs)
    if total == 0:
        return [], []

    # Precompute tokens + ngram membership per tab.
    tab_grams = {}
    for tab in tabs:
        toks = _tab_tokens(tab)
        tab_grams[tab["key"]] = _ngrams(toks)

    # Document frequency for every candidate n-gram.
    df = {}
    for grams in tab_grams.values():
        for g in grams:
            df[g] = df.get(g, 0) + 1

    # Candidate seeds: appear in >=min_df tabs. "Rare across the whole set"
    # applies to bare single words — a lone common word (df > half the tabs)
    # isn't a topic. Multi-word phrases are inherently meaningful once repeated,
    # so they skip the rareness gate.
    rare_ceiling = max(min_df, total * 0.5)
    candidates = []
    for gram, count in df.items():
        if count < min_df:
            continue
        words = gram.count(" ") + 1
        if words == 1 and count > rare_ceiling:
            continue  # too common to be a topic on its own
        candidates.append((words, count, gram))

    # Greedy: the DOMINANT repeated phrase wins first (highest document
    # frequency). Length is only a tiebreak, so at equal df the 2-word
    # "rhythm heaven" beats bare "rhythm" and claims the whole topic instead
    # of letting a longer-but-rarer "rhythm heaven fever" fragment it.
    # (words, count, gram) -> sort by count desc, words desc, gram alpha.
    candidates.sort(key=lambda c: (-c[1], -c[0], c[2]))

    claimed = {}          # tab_key -> cluster_id
    clusters = []
    for words, count, gram in candidates:
        members = []
        for tab in tabs:
            k = tab["key"]
            if k in claimed:
                continue
            if (gram, k) in splits:
                continue
            if gram in tab_grams[k]:
                members.append(k)
        if len(members) >= min_df:
            cid = "seed:" + gram
            for k in members:
                claimed[k] = cid
            clusters.append({
                "id": cid,
                "label": _titleize(gram),
                "kind": "seed",
                "tab_keys": members,
            })

    # Domain fallback for whatever's left.
    by_domain = {}
    for tab in tabs:
        k = tab["key"]
        if k in claimed:
            continue
        dom = registered_domain(tab.get("url", ""))
        if not dom:
            continue
        by_domain.setdefault(dom, []).append(k)

    for dom in sorted(by_domain):
        members = by_domain[dom]
        if len(members) >= min_df:
            cid = "domain:" + dom
            for k in members:
                claimed[k] = cid
            clusters.append({
                "id": cid,
                "label": dom,
                "kind": "domain",
                "tab_keys": members,
            })

    unclustered = [tab["key"] for tab in tabs if tab["key"] not in claimed]

    # Stable output ordering: biggest clusters first, seeds before domains,
    # then label. (The greedy pass already fixed membership; this is display.)
    clusters.sort(key=lambda c: (-len(c["tab_keys"]), c["kind"] != "seed", c["label"].lower()))
    return clusters, unclustered


def _titleize(gram):
    return " ".join(w.capitalize() for w in gram.split())

"""Block editor storage helpers.

The admin editor stores a JSON list of blocks in ``BlogModel.description``.
This module cleans the blocks (allowlists, length limits, safe URLs) and renders
them to HTML. All text is escaped and rich text passes an HTML allowlist, so a
post can never inject scripts or event handlers into the public site.
"""
import json
import re
import uuid
from html import escape
from html.parser import HTMLParser
from urllib.parse import parse_qs, urlparse

from django.utils.safestring import mark_safe

# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

_BLOCK_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
_UNSAFE_URL_CHARS = re.compile(r"[\x00-\x1f\x7f\"'<>`\\]")
_SAFE_COLOR_RE = re.compile(
    r"^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}"
    r"(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|transparent|[a-zA-Z]{3,20})$"
)
_YOUTUBE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,20}$")
_APARAT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,30}$")
_VIMEO_ID_RE = re.compile(r"^\d{5,15}$")

ALIGN_VALUES = {"right", "center", "left"}
IMAGE_ALIGNS = {"right", "center", "left", "full"}
CALLOUT_TONES = {"info", "success", "warning", "danger", "tip"}
BUTTON_STYLES = {"primary", "outline", "soft"}
VIDEO_LANGUAGES = {"html", "css", "javascript", "python", "django", "sql", "bash", "json", "text"}


def _new_id():
    return uuid.uuid4().hex[:10]


def _text(value, max_len=500):
    if value is None:
        return ""
    return str(value).strip()[:max_len]


def _bool(value):
    return value is True or value == 1 or value == "1" or value == "true"


def _safe_url(value, allow_mailto=False):
    """Return a safe URL or an empty string. Blocks javascript:, data: and //."""
    url = _text(value, 2000)
    if not url or _UNSAFE_URL_CHARS.search(url):
        return ""
    if url.startswith("//"):
        return ""
    lower = url.lower()
    if lower.startswith(("http://", "https://", "/")):
        return url
    if allow_mailto and lower.startswith(("mailto:", "tel:")):
        return url
    return ""


# ---------------------------------------------------------------------------
# Rich text sanitizer (allowlist)
# ---------------------------------------------------------------------------

_ALLOWED_TAGS = {
    "strong", "b", "em", "i", "u", "s", "strike", "del", "mark", "span", "a",
    "br", "code", "sub", "sup", "ul", "ol", "li", "p",
}
_VOID_TAGS = {"br"}
_DROP_CONTENT_TAGS = {
    "script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math",
}


class _RichTextSanitizer(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.stack = []
        self.skip_depth = 0

    def handle_starttag(self, tag, attrs):
        tag = (tag or "").lower()
        if tag in _DROP_CONTENT_TAGS:
            self.skip_depth += 1
            return
        if self.skip_depth or tag not in _ALLOWED_TAGS:
            return
        attr_html = self._build_attrs(tag, attrs)
        if tag in _VOID_TAGS:
            self.out.append(f"<{tag}{attr_html}>")
        else:
            self.stack.append(tag)
            self.out.append(f"<{tag}{attr_html}>")

    def handle_startendtag(self, tag, attrs):
        tag = (tag or "").lower()
        if self.skip_depth:
            return
        if tag == "br":
            self.out.append("<br>")
        elif tag in _ALLOWED_TAGS:
            self.handle_starttag(tag, attrs)
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        tag = (tag or "").lower()
        if tag in _DROP_CONTENT_TAGS:
            if self.skip_depth:
                self.skip_depth -= 1
            return
        if self.skip_depth or tag not in _ALLOWED_TAGS or tag in _VOID_TAGS:
            return
        if tag in self.stack:
            while self.stack:
                top = self.stack.pop()
                self.out.append(f"</{top}>")
                if top == tag:
                    break

    def handle_data(self, data):
        if not self.skip_depth:
            self.out.append(escape(data, quote=False))

    def result(self):
        while self.stack:
            self.out.append(f"</{self.stack.pop()}>")
        return "".join(self.out)

    @staticmethod
    def _safe_style(value):
        declarations = []
        for part in str(value or "").split(";"):
            if ":" not in part:
                continue
            prop, val = part.split(":", 1)
            prop = prop.strip().lower()
            val = val.strip()
            allowed = False
            if prop in ("color", "background-color"):
                allowed = bool(_SAFE_COLOR_RE.match(val))
            elif prop == "font-weight":
                allowed = bool(re.match(r"^(bold|bolder|[1-9]00)$", val))
            elif prop in ("font-style",):
                allowed = bool(re.match(r"^(italic|oblique)$", val))
            elif prop in ("text-decoration", "text-decoration-line"):
                allowed = bool(re.match(r"^(none|underline|line-through)(\s+(underline|line-through))?$", val))
            if allowed:
                declarations.append(f"{prop}:{val}")
        return ";".join(declarations)

    def _build_attrs(self, tag, attrs):
        attrs_map = {str(k).lower(): v for k, v in attrs if k}
        result = []
        if tag == "a":
            href = _safe_url(attrs_map.get("href", ""), allow_mailto=True)
            if href:
                result.append(f' href="{escape(href, quote=True)}"')
                if attrs_map.get("target") == "_blank":
                    result.append(' target="_blank" rel="noopener noreferrer nofollow"')
            title = _text(attrs_map.get("title", ""), 200)
            if title:
                result.append(f' title="{escape(title, quote=True)}"')
        if tag in ("span", "mark"):
            style = self._safe_style(attrs_map.get("style", ""))
            if style:
                result.append(f' style="{escape(style, quote=True)}"')
        return "".join(result)


def sanitize_rich(value, max_len=30000):
    raw = "" if value is None else str(value)
    if len(raw) > max_len:
        raw = raw[:max_len]
    parser = _RichTextSanitizer()
    try:
        parser.feed(raw)
        parser.close()
    except Exception:
        return escape(raw, quote=False)
    return parser.result()


def _plain_len(html_text):
    return len(re.sub(r"<[^>]+>", "", html_text or "").strip())


# ---------------------------------------------------------------------------
# Video embeds
# ---------------------------------------------------------------------------

def video_embed(url):
    """Return dict(kind, src, ...) for a supported video URL, else None."""
    url = _safe_url(url)
    if not url:
        return None
    lower = url.lower()
    if lower.endswith(".mp4") or lower.endswith(".webm"):
        return {"kind": "file", "src": url, "poster": ""}

    parsed = urlparse(url)
    host = parsed.netloc.lower().split(":")[0]
    if host.startswith("www."):
        host = host[4:]
    path = parsed.path
    video_id = ""

    if host in ("youtube.com", "m.youtube.com", "youtube-nocookie.com"):
        if path == "/watch":
            video_id = (parse_qs(parsed.query).get("v") or [""])[0]
        elif path.startswith("/shorts/"):
            video_id = path.split("/shorts/", 1)[1].split("/")[0]
        elif path.startswith("/embed/"):
            video_id = path.split("/embed/", 1)[1].split("/")[0]
        elif path.startswith("/live/"):
            video_id = path.split("/live/", 1)[1].split("/")[0]
        if _YOUTUBE_ID_RE.match(video_id):
            return {
                "kind": "iframe",
                "src": f"https://www.youtube-nocookie.com/embed/{video_id}",
                "title": "ویدیوی یوتیوب",
                "ratio": "16 / 9",
            }
    elif host == "youtu.be":
        video_id = path.strip("/").split("/")[0]
        if _YOUTUBE_ID_RE.match(video_id):
            return {
                "kind": "iframe",
                "src": f"https://www.youtube-nocookie.com/embed/{video_id}",
                "title": "ویدیوی یوتیوب",
                "ratio": "16 / 9",
            }
    elif host.endswith("aparat.com"):
        parts = [p for p in path.split("/") if p]
        if len(parts) >= 2 and parts[0] in ("v", "video"):
            video_id = parts[1]
            if _APARAT_ID_RE.match(video_id):
                return {
                    "kind": "iframe",
                    "src": f"https://www.aparat.com/video/video/embed/videohash/{video_id}/vt/frame",
                    "title": "ویدیوی آپارات",
                    "ratio": "16 / 9",
                }
    elif host.endswith("vimeo.com"):
        parts = [p for p in path.split("/") if p]
        if parts and _VIMEO_ID_RE.match(parts[-1]):
            return {
                "kind": "iframe",
                "src": f"https://player.vimeo.com/video/{parts[-1]}",
                "title": "ویدیوی ویمیو",
                "ratio": "16 / 9",
            }
    return {"kind": "link", "src": url, "title": "ویدیو"}


# ---------------------------------------------------------------------------
# Normalization
# ---------------------------------------------------------------------------

def _normalize_rich_block(block, block_type):
    rich = sanitize_rich(block.get("html", ""))
    result = {"id": _block_id(block), "type": block_type, "html": rich}
    align = block.get("align", "right")
    result["align"] = align if align in ALIGN_VALUES else "right"
    return result


def _block_id(block):
    value = str(block.get("id", ""))
    return value if _BLOCK_ID_RE.match(value) else _new_id()


def _normalize_image(block):
    width = block.get("width", 100)
    try:
        width = int(float(width))
    except (TypeError, ValueError):
        width = 100
    width = max(25, min(100, width))
    align = block.get("align", "center")
    return {
        "id": _block_id(block),
        "type": "image",
        "url": _safe_url(block.get("url", "")),
        "alt": _text(block.get("alt", ""), 200),
        "caption": _text(block.get("caption", ""), 300),
        "align": align if align in IMAGE_ALIGNS else "center",
        "width": width,
    }


def _normalize_gallery(block):
    images = []
    raw_images = block.get("images", [])
    if isinstance(raw_images, list):
        for item in raw_images[:24]:
            if not isinstance(item, dict):
                continue
            url = _safe_url(item.get("url", ""))
            if not url:
                continue
            images.append({"url": url, "caption": _text(item.get("caption", ""), 250)})
    try:
        columns = int(block.get("columns", 2))
    except (TypeError, ValueError):
        columns = 2
    return {
        "id": _block_id(block),
        "type": "gallery",
        "images": images,
        "columns": max(2, min(4, columns)),
    }


def _normalize_table(block):
    raw_headers = block.get("headers", [])
    headers = [_text(cell, 300) for cell in raw_headers[:8]] if isinstance(raw_headers, list) else []
    if not headers:
        headers = ["ستون ۱", "ستون ۲"]
    col_count = len(headers)
    rows = []
    raw_rows = block.get("rows", [])
    if isinstance(raw_rows, list):
        for row in raw_rows[:80]:
            if not isinstance(row, list):
                continue
            cells = [_text(cell, 500) for cell in row[:col_count]]
            cells += [""] * (col_count - len(cells))
            rows.append(cells)
    return {"id": _block_id(block), "type": "table", "headers": headers, "rows": rows}


def _normalize_columns(block, depth):
    raw_columns = block.get("columns", [])
    columns = []
    if isinstance(raw_columns, list):
        for col in raw_columns[:3]:
            if not isinstance(col, dict):
                col = {}
            nested = normalize_list(col.get("blocks", []), depth=depth + 1, allow_columns=False)
            columns.append({"blocks": nested[:40]})
    if len(columns) < 2:
        columns = [{"blocks": []}, {"blocks": []}]
    raw_ratios = block.get("ratios", [])
    ratios = []
    if isinstance(raw_ratios, list):
        for value in raw_ratios[: len(columns)]:
            try:
                ratios.append(max(1, min(3, int(value))))
            except (TypeError, ValueError):
                ratios.append(1)
    ratios += [1] * (len(columns) - len(ratios))
    return {"id": _block_id(block), "type": "columns", "columns": columns, "ratios": ratios}


def _normalize_block(block, depth=0, allow_columns=True):
    if not isinstance(block, dict):
        return None
    block_type = str(block.get("type", "paragraph"))

    if block_type == "paragraph":
        return _normalize_rich_block(block, "paragraph")
    if block_type == "heading":
        result = _normalize_rich_block(block, "heading")
        try:
            level = int(block.get("level", 2))
        except (TypeError, ValueError):
            level = 2
        result["level"] = level if level in (2, 3, 4) else 2
        return result
    if block_type == "quote":
        result = _normalize_rich_block(block, "quote")
        result["cite"] = _text(block.get("cite", ""), 200)
        return result
    if block_type == "callout":
        result = _normalize_rich_block(block, "callout")
        tone = block.get("tone", "info")
        result["tone"] = tone if tone in CALLOUT_TONES else "info"
        result["title"] = _text(block.get("title", ""), 120)
        return result
    if block_type == "image":
        return _normalize_image(block)
    if block_type == "gallery":
        return _normalize_gallery(block)
    if block_type == "table":
        return _normalize_table(block)
    if block_type == "button":
        align = block.get("align", "right")
        style = block.get("style", "primary")
        return {
            "id": _block_id(block),
            "type": "button",
            "text": _text(block.get("text", ""), 120) or "دکمه",
            "url": _safe_url(block.get("url", ""), allow_mailto=True),
            "style": style if style in BUTTON_STYLES else "primary",
            "align": align if align in ALIGN_VALUES else "right",
            "new_tab": _bool(block.get("new_tab", False)),
        }
    if block_type == "video":
        return {
            "id": _block_id(block),
            "type": "video",
            "url": _safe_url(block.get("url", "")),
            "caption": _text(block.get("caption", ""), 300),
        }
    if block_type == "code":
        language = _text(block.get("language", "text"), 20).lower()
        return {
            "id": _block_id(block),
            "type": "code",
            "language": language if language in VIDEO_LANGUAGES else "text",
            "code": str(block.get("code", "") or "")[:20000],
        }
    if block_type == "separator":
        return {"id": _block_id(block), "type": "separator"}
    if block_type == "columns" and allow_columns and depth == 0:
        return _normalize_columns(block, depth)
    return None


def normalize_list(data, depth=0, allow_columns=True):
    if not isinstance(data, list):
        return []
    blocks = []
    for item in data:
        block = _normalize_block(item, depth=depth, allow_columns=allow_columns)
        if block is not None:
            blocks.append(block)
    return blocks[:200]


def _load_json(raw):
    if isinstance(raw, (list, dict)):
        return raw, True
    if not isinstance(raw, str):
        return None, False
    text = raw.strip()
    if not text:
        return None, True
    try:
        return json.loads(text), True
    except (TypeError, ValueError):
        return None, False


def normalize_blocks(raw):
    """Return a clean list of blocks from JSON text or a Python list."""
    data, ok = _load_json(raw)
    if ok:
        return normalize_list(data)
    return []


def editor_blocks(raw):
    """Blocks for the admin editor. Old plain-text posts become paragraphs."""
    if isinstance(raw, str) and raw.strip():
        data, ok = _load_json(raw)
        if ok and isinstance(data, list):
            return normalize_list(data)
        # Legacy plain text.
        text = raw.replace("\r\n", "\n").replace("\r", "\n")
        blocks = []
        for chunk in re.split(r"\n\s*\n", text):
            chunk = chunk.strip()
            if not chunk:
                continue
            blocks.append({
                "id": _new_id(),
                "type": "paragraph",
                "html": escape(chunk, quote=False).replace("\n", "<br>"),
                "align": "right",
            })
        return blocks
    return normalize_blocks(raw)


# ---------------------------------------------------------------------------
# Rendering
# ---------------------------------------------------------------------------

def _align_class(align):
    return {"right": "bp-align-right", "center": "bp-align-center", "left": "bp-align-left"}.get(align, "bp-align-right")


def _render_block(block, depth=0):
    block_type = block["type"]
    align_class = _align_class(block.get("align", "right"))

    if block_type == "paragraph":
        if not _plain_len(block["html"]) and "<br" not in block["html"]:
            return ""
        return f'<p class="bp-p {align_class}">{block["html"]}</p>'

    if block_type == "heading":
        level = block.get("level", 2)
        return f'<h{level} class="bp-heading bp-h{level} {align_class}">{block["html"]}</h{level}>'

    if block_type == "quote":
        cite = block.get("cite", "")
        cite_html = f'<cite>{escape(cite)}</cite>' if cite else ""
        return f'<blockquote class="bp-quote {align_class}">{block["html"]}{cite_html}</blockquote>'

    if block_type == "callout":
        title = block.get("title", "")
        title_html = f'<div class="bp-callout-title">{escape(title)}</div>' if title else ""
        return (
            f'<div class="bp-callout bp-callout-{block["tone"]}">'
            f'{title_html}<div class="bp-callout-body">{block["html"]}</div></div>'
        )

    if block_type == "image":
        url = block.get("url", "")
        if url:
            img = (
                f'<img src="{escape(url, quote=True)}" alt="{escape(block.get("alt", ""), quote=True)}" '
                f'loading="lazy" decoding="async">'
            )
        else:
            img = '<div class="bp-image-empty">تصویر انتخاب نشده است</div>'
        caption = block.get("caption", "")
        caption_html = f"<figcaption>{escape(caption)}</figcaption>" if caption else ""
        width = block.get("width", 100)
        img_align = block.get("align", "center")
        return (
            f'<figure class="bp-figure bp-img-align-{img_align}" style="--bp-w:{width}%">'
            f'{img}{caption_html}</figure>'
        )

    if block_type == "gallery":
        images = block.get("images", [])
        if not images:
            return ""
        cols = block.get("columns", 2)
        items = []
        for image in images:
            caption = image.get("caption", "")
            cap_html = f"<figcaption>{escape(caption)}</figcaption>" if caption else ""
            items.append(
                '<figure class="bp-gallery-item">'
                f'<img src="{escape(image["url"], quote=True)}" alt="{escape(caption, quote=True)}" loading="lazy" decoding="async">'
                f'{cap_html}</figure>'
            )
        return f'<div class="bp-gallery bp-gallery-{cols}" style="--bp-cols:{cols}">{"".join(items)}</div>'

    if block_type == "table":
        headers = "".join(f"<th>{escape(cell)}</th>" for cell in block["headers"])
        rows_html = []
        for row in block["rows"]:
            cells = "".join(f"<td>{escape(cell)}</td>" for cell in row)
            rows_html.append(f"<tr>{cells}</tr>")
        return (
            '<div class="bp-table-wrap"><table class="bp-table">'
            f"<thead><tr>{headers}</tr></thead><tbody>{''.join(rows_html)}</tbody></table></div>"
        )

    if block_type == "button":
        url = block.get("url") or "#"
        target = ' target="_blank" rel="noopener noreferrer nofollow"' if block.get("new_tab") else ""
        return (
            f'<div class="bp-button-row {align_class}">'
            f'<a class="bp-btn bp-btn-{block["style"]}" href="{escape(url, quote=True)}"{target}>'
            f'{escape(block["text"])}</a></div>'
        )

    if block_type == "video":
        embed = video_embed(block.get("url", ""))
        caption = block.get("caption", "")
        caption_html = f'<figcaption class="bp-video-caption">{escape(caption)}</figcaption>' if caption else ""
        if not embed:
            return '<div class="bp-video bp-video-empty">نشانی ویدیو را وارد کنید</div>'
        if embed["kind"] == "iframe":
            return (
                '<figure class="bp-video">'
                f'<div class="bp-video-frame"><iframe src="{escape(embed["src"], quote=True)}" '
                f'title="{escape(embed.get("title", "ویدیو"), quote=True)}" loading="lazy" '
                'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" '
                'allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>'
                f"{caption_html}</figure>"
            )
        if embed["kind"] == "file":
            return (
                '<figure class="bp-video">'
                f'<video controls preload="metadata" src="{escape(embed["src"], quote=True)}"></video>'
                f"{caption_html}</figure>"
            )
        return (
            '<div class="bp-button-row bp-align-center">'
            f'<a class="bp-btn bp-btn-outline" href="{escape(embed["src"], quote=True)}" target="_blank" rel="noopener noreferrer nofollow">مشاهده ویدیو</a></div>'
        )

    if block_type == "code":
        language = block.get("language", "text")
        return (
            '<div class="bp-code-wrap">'
            f'<div class="bp-code-head"><span>{escape(language)}</span></div>'
            f'<pre class="bp-code" dir="ltr"><code>{escape(block["code"])}</code></pre></div>'
        )

    if block_type == "separator":
        return '<hr class="bp-sep">'

    if block_type == "columns" and depth == 0:
        columns = block.get("columns", [])
        ratios = block.get("ratios", [1] * len(columns))
        # Only simple integer ratios go into the inline style.
        template = " ".join(f"{min(3, max(1, int(r)))}fr" for r in ratios[: len(columns)] or [1])
        parts = []
        for col in columns:
            inner = "".join(_render_block(child, depth=1) for child in col.get("blocks", []))
            parts.append(f'<div class="bp-col">{inner}</div>')
        return (
            f'<div class="bp-columns" style="grid-template-columns:{template}">'
            f'{"".join(parts)}</div>'
        )

    return ""


def render_blocks(raw):
    """Render stored description (new JSON blocks or legacy plain text) to safe HTML."""
    if isinstance(raw, str):
        text = raw.strip()
        if not text:
            return mark_safe("")
        try:
            data = json.loads(text)
        except (TypeError, ValueError):
            # Legacy plain-text post. Escape it, then keep line breaks.
            paragraphs = []
            normalized = text.replace("\r\n", "\n").replace("\r", "\n")
            for chunk in re.split(r"\n\s*\n", normalized):
                chunk = chunk.strip()
                if chunk:
                    paragraphs.append(f'<p class="bp-p">{escape(chunk, quote=False).replace(chr(10), "<br>")}</p>')
            return mark_safe("".join(paragraphs))
        if not isinstance(data, list):
            return mark_safe(f'<p class="bp-p">{escape(text, quote=False)}</p>')
        data = normalize_list(data)
    elif isinstance(raw, list):
        data = normalize_list(raw)
    else:
        return mark_safe("")

    html = "".join(_render_block(block) for block in data)
    return mark_safe(html)

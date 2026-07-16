"""Guard rails on the visible UI copy in index.html.

The design/stranger audits turn on exact words ("read every visible string out
loud"). These are cheap grep-style assertions that keep the renamed terms from
creeping back and keep deleted controls deleted. index.html is a single static
file with no build step, so a substring check over its text is a faithful proxy
for what a user sees.
"""

import os
import unittest

HTML_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                         "index.html")


class UICopyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(HTML_PATH, encoding="utf-8") as f:
            cls.html = f.read()

    def assertPresent(self, needle):
        self.assertIn(needle, self.html, f"expected to find {needle!r} in index.html")

    def assertAbsent(self, needle):
        self.assertNotIn(needle, self.html, f"did NOT expect {needle!r} in index.html")


class TestF11SortToggleGone(UICopyTest):
    def test_no_sort_control_or_state(self):
        self.assertAbsent('id="sort"')
        self.assertAbsent("data-sort")
        self.assertAbsent("le_sort")
        self.assertAbsent("readyCompare")
        self.assertAbsent("Closeable first")

    def test_ready_shelf_exists(self):
        self.assertPresent("ready-shelf")
        self.assertPresent("ready to close — every tab settled")


class TestF12SplitsDemoted(UICopyTest):
    def test_no_split_wording_in_ui(self):
        self.assertAbsent("Remembered splits")
        self.assertAbsent(">Unmake<")
        self.assertAbsent('"Unmake"')

    def test_pulled_out_footnote_and_put_back(self):
        self.assertPresent("pulled out of topics")
        self.assertPresent("Put back")


class TestF14Renames(UICopyTest):
    def test_dated_chip_is_now_date(self):
        # the code value stays "dated"; the visible label is "Date"
        self.assertPresent('["dated", "Date"')
        self.assertAbsent('["dated", "Dated"')

    def test_napped_is_now_asleep(self):
        self.assertPresent('"napped", "asleep"')      # class stays, label is asleep
        self.assertAbsent('"napped", "napped"')
        self.assertPresent("its address comes back when you visit it")  # new tooltip

    def test_ambient_copy_replaced(self):
        self.assertPresent("always open anyway")
        self.assertAbsent("not really intents")

    def test_unclustered_is_everything_else(self):
        self.assertPresent("Everything else")
        self.assertAbsent('"Unclustered"')            # no visible label (code var stays)

    def test_done_log_tab_is_archive(self):
        # the view label lives in the sidebar source list (Batch 3), built in JS.
        # The redesign renamed it "Archive"; the view header echoes it and keeps
        # the brand line as a subtitle.
        self.assertPresent('["done", "Archive"]')
        self.assertPresent('"Archive"')
        self.assertPresent("what you tied off")
        self.assertAbsent(">Done log<")
        self.assertAbsent('data-view="done">Done log')

    def test_hover_jump_arrow_affordance(self):
        self.assertPresent("jump-arrow")
        self.assertPresent("↗")


class TestSetAsideAndCompactNote(UICopyTest):
    def test_sidebar_section_renamed_set_aside(self):
        # the section header over Duplicates/Localhost is "Set aside" now;
        # "always open anyway" survives only as the Homepages group subtitle.
        self.assertPresent(">Set aside<")
        self.assertAbsent(">Always open anyway<")
        self.assertPresent("always open anyway")   # still the Homepages subtitle

    def test_compact_note_keeps_title(self):
        # Opening a note in compact view must not collapse the title. The
        # redesign swapped the old "noting" class for a ✎ toggle that drops the
        # note onto its OWN full-width row (flex-basis:100%, ordered last), so
        # the title's row is never disturbed. Guard the mechanism that holds
        # that invariant up.
        self.assertPresent(".tab.compact .note-toggle")
        self.assertPresent(".tab.compact .compact-note { flex-basis: 100%; order: 9; }")
        self.assertPresent('el("div", "compact-note")')


class TestNewGroupings(UICopyTest):
    def test_searches_and_media_are_sidebar_sources(self):
        self.assertPresent("renderSearches")
        self.assertPresent("renderMedia")
        self.assertPresent('["searches", "Searches"]')
        self.assertPresent('["media", "Media"]')

    def test_by_category_view(self):
        self.assertPresent("renderByCategory")
        self.assertPresent('["category", "By category"]')


class TestF13FirstWin(UICopyTest):
    def test_checklist_replaces_intro(self):
        self.assertPresent("le_firstwin_done")
        self.assertAbsent("le_seen_intro")

    def test_three_steps_name_the_chips(self):
        self.assertPresent("Write a why-note on any tab")
        # the chip is labelled "To-do" now (the stored value stays "do")
        self.assertPresent("To-do, Read, Date, Done, or Let go")
        self.assertPresent("turns green")

    def test_quick_win_opener(self):
        self.assertPresent("Start easy")
        self.assertPresent("risks nothing")


class TestF15HeaderDiet(UICopyTest):
    def test_collapse_all_is_a_text_link_not_header_button(self):
        # header button removed; a rebuilt link lives above the list
        self.assertAbsent('class="btn" id="collapse-all"')
        self.assertPresent("makeCollapseLink")
        self.assertPresent("linkbtn")


class TestBatch3Theme(UICopyTest):
    def test_accent_replaces_yarn(self):
        self.assertPresent("--accent:")
        self.assertPresent("--accent-soft")
        self.assertAbsent("--yarn")
        self.assertAbsent("var(--yarn)")

    def test_native_control_plumbing(self):
        # Theme is explicit now, not system-driven: boot.js stamps data-theme on
        # <html> before first paint, so each theme declares its own color-scheme
        # instead of handing the choice to the OS via "light dark".
        self.assertPresent("color-scheme: light")
        self.assertPresent("color-scheme: dark")
        self.assertAbsent("prefers-color-scheme")
        self.assertPresent("accent-color: var(--accent)")

    def test_spool_presets_and_default_denim(self):
        for spool in ("denim", "thread", "violet", "rose", "terracotta"):
            self.assertPresent(f'data-spool="{spool}"')
        self.assertPresent("le_spool")
        self.assertPresent('|| "denim"')          # boot default before first paint

    def test_semantic_colors_never_themed(self):
        # green/amber must not be pulled into any spool block
        for spool in ("denim", "thread", "violet", "rose", "terracotta"):
            self.assertAbsent(f'[data-spool="{spool}"] {{ --green')
            self.assertAbsent(f'[data-spool="{spool}"] {{ --amber')


class TestBatch3Sidebar(UICopyTest):
    def test_sidebar_supersedes_top_tabs_and_panels(self):
        self.assertPresent('class="sidebar"')
        self.assertPresent("side-item")
        self.assertPresent("renderSidebar")
        # old top view tab bar and top panel builder are gone
        self.assertAbsent('class="views"')
        self.assertAbsent("renderSpecialPanels")

    def test_ambient_groups_are_sidebar_sources(self):
        self.assertPresent("renderDuplicates")
        self.assertPresent("renderLocalhost")
        self.assertPresent("renderHomepages")


class TestAIBriefExport(UICopyTest):
    def test_brief_button_and_toast_copy(self):
        # the per-cluster button label and the confirm toast, verbatim
        self.assertPresent("Export as AI brief")
        self.assertPresent("Brief copied — paste it into any AI.")

    def test_brief_export_is_wired(self):
        self.assertPresent("function exportBrief")
        self.assertPresent("/api/brief?cluster=")
        # copy-to-clipboard first: no share/send-to integration
        self.assertPresent("navigator.clipboard")


class TestBatch3MacNative(UICopyTest):
    def test_translucent_toolbar_and_reduced_motion(self):
        self.assertPresent("backdrop-filter")
        self.assertPresent("prefers-reduced-motion")
        self.assertPresent("focus-visible")

    def test_no_sf_symbols(self):
        # SF Symbols are Apple-app-only; the web UI must not embed them.
        self.assertAbsent("SF Symbols")
        self.assertAbsent("sf-symbol")


if __name__ == "__main__":
    unittest.main()

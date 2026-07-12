"""Unit tests for the per-verdict "settled" rule (F2).

`is_settled` is the single server-side definition of "safe to close" and is
mirrored knowingly in index.html's isSettled(). These tests pin the per-verdict
behavior so the two can't silently drift.
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.server import is_settled  # noqa: E402


def tab(verdict="", note="", verdict_date=""):
    return {"verdict": verdict, "note": note, "verdict_date": verdict_date}


class TestIsSettled(unittest.TestCase):
    def test_no_verdict_never_settled(self):
        self.assertFalse(is_settled(tab()))
        # a note alone, without a verdict, is not a decision
        self.assertFalse(is_settled(tab(note="I should read this")))

    def test_done_and_let_go_settle_on_verdict_alone(self):
        self.assertTrue(is_settled(tab(verdict="done")))
        self.assertTrue(is_settled(tab(verdict="let go")))

    def test_read_settles_on_verdict_alone(self):
        # a read-later needs no essay
        self.assertTrue(is_settled(tab(verdict="read")))
        self.assertTrue(is_settled(tab(verdict="read", note="")))

    def test_dated_settles_only_once_a_date_is_set(self):
        self.assertFalse(is_settled(tab(verdict="dated")))
        self.assertFalse(is_settled(tab(verdict="dated", verdict_date="   ")))
        self.assertTrue(is_settled(tab(verdict="dated", verdict_date="2026-07-20")))

    def test_do_still_requires_a_note(self):
        # an action without a what is a trap
        self.assertFalse(is_settled(tab(verdict="do")))
        self.assertFalse(is_settled(tab(verdict="do", note="   ")))
        self.assertTrue(is_settled(tab(verdict="do", note="email the vendor")))

    def test_missing_keys_are_safe(self):
        # defensive: a sparse dict shouldn't raise
        self.assertFalse(is_settled({}))
        self.assertTrue(is_settled({"verdict": "read"}))


if __name__ == "__main__":
    unittest.main()

import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { createRef } from "react";
import { describe, it, expect, vi } from "vitest";
import VideoCutter from "./VideoCutter";
import type { CutInterval, VideoCutterHandle } from "./types";

/* ── helpers ─────────────────────────────────────────────── */

/** Helper to create a mock video.duration in seconds */
const VIDEO_DURATION_SEC = 100; // → 100 000 ms

/**
 * Retrieve the <video> element and set mock properties.
 * Uses `Object.defineProperty` for read-only attributes so that
 * `el.duration` returns the given value and `el.currentTime`
 * can be both read and written.
 */
function mockVideo(
  container: HTMLElement,
  overrides: { duration?: number; currentTime?: number } = {},
) {
  const video = container.querySelector("video")!;
  if (!video) throw new Error("<video> not found");

  const dur = overrides.duration ?? VIDEO_DURATION_SEC;
  Object.defineProperty(video, "duration", {
    value: dur,
    configurable: true,
    writable: false,
  });

  if (overrides.currentTime !== undefined) {
    Object.defineProperty(video, "currentTime", {
      value: overrides.currentTime,
      configurable: true,
      writable: true,
    });
  }

  return video;
}

/** Render the cutter and fire `loadedmetadata` so duration is known. */
function setup(overrides: { onCutsChange?: (cuts: CutInterval[]) => void } = {}) {
  const ref = createRef<VideoCutterHandle>();
  const onChange = overrides.onCutsChange ?? vi.fn();

  const utils = render(
    <VideoCutter src="test.mp4" ref={ref} onCutsChange={onChange} />,
  );

  const video = mockVideo(utils.container, { duration: VIDEO_DURATION_SEC });
  fireEvent.loadedMetadata(video);

  return { ref, onChange, video, ...utils };
}

const sampleCut: CutInterval = { id: "cut-a", startMs: 3_000, endMs: 8_000 };

/* ── tests ───────────────────────────────────────────────── */

describe("VideoCutter", () => {
  /* ── rendering ──────────────────────────────────────── */
  describe("rendering", () => {
    it("renders a <video> element with the given src", () => {
      const { container } = render(<VideoCutter src="some-video.mp4" />);
      expect(container.querySelector("video")).toHaveAttribute(
        "src",
        "some-video.mp4",
      );
    });

    it("shows start time (0:00.000) and duration after metadata load", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, { duration: 120 });
      fireEvent.loadedMetadata(video);

      expect(screen.getByText("0:00.000")).toBeInTheDocument();
      expect(screen.getByText("2:00.000")).toBeInTheDocument();
    });
  });

  /* ── imperative handle (ref API) ───────────────────── */
  describe("ref API", () => {
    it("getCuts returns empty array initially", () => {
      const { ref } = setup();
      expect(ref.current!.getCuts()).toEqual([]);
    });

    it("addCut appends cuts (async state)", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      expect(ref.current!.getCuts()).toEqual([sampleCut]);
    });

    it("addCut supports multiple cuts (async state)", async () => {
      const { ref } = setup();
      const b: CutInterval = { id: "b", startMs: 0, endMs: 1_000 };
      await act(async () => {
        ref.current!.addCut(sampleCut, b);
      });
      // mergeCuts sorts by startMs, so b (0ms) comes before sampleCut (3000ms)
      expect(ref.current!.getCuts()).toEqual([b, sampleCut]);
    });

    it("removeCut removes a cut by id (async state)", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      await act(async () => {
        ref.current!.removeCut("cut-a");
      });
      expect(ref.current!.getCuts()).toEqual([]);
    });

    it("removeCut is a no-op for non-existent id (async state)", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      await act(async () => {
        ref.current!.removeCut("does-not-exist");
      });

      // Should still have the single cut
      await waitFor(() => {
        expect(ref.current!.getCuts()).toHaveLength(1);
      });
    });

    it("setCuts replaces all cuts (async state)", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      const replacement: CutInterval = {
        id: "new",
        startMs: 5_000,
        endMs: 10_000,
      };
      await act(async () => {
        ref.current!.setCuts([replacement]);
      });
      expect(ref.current!.getCuts()).toEqual([replacement]);
    });

    it("clearCuts removes all cuts (async state)", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      await act(async () => {
        ref.current!.clearCuts();
      });
      expect(ref.current!.getCuts()).toEqual([]);
    });
  });

  /* ── onCutsChange callback ─────────────────────────── */
  describe("onCutsChange callback", () => {
    it("fires on addCut", async () => {
      const onChange = vi.fn();
      const { ref } = setup({ onCutsChange: onChange });
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      expect(onChange).toHaveBeenCalledWith([sampleCut]);
    });

    it("fires on removeCut", async () => {
      const onChange = vi.fn();
      const { ref } = setup({ onCutsChange: onChange });
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      onChange.mockClear();

      await act(async () => {
        ref.current!.removeCut("cut-a");
      });
      expect(onChange).toHaveBeenCalledWith([]);
    });

    it("fires on clearCuts", async () => {
      const onChange = vi.fn();
      const { ref } = setup({ onCutsChange: onChange });
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      onChange.mockClear();

      await act(async () => {
        ref.current!.clearCuts();
      });
      expect(onChange).toHaveBeenCalledWith([]);
    });
  });

  /* ── marker buttons ────────────────────────────────── */
  describe("marker controls", () => {
    it('sets start marker via "Set Start @ Current" button', () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 15,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));

      expect(screen.getByText(/Start:/)).toHaveTextContent("0:15.000");
    });

    it('sets end marker via "Set End @ Current" button', () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 42,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      expect(screen.getByText(/End:/)).toHaveTextContent("0:42.000");
    });

    it("appears after both markers are set", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 5,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      expect(screen.getByText("✂️ Keep Selected")).toBeInTheDocument();
      expect(screen.getByText("🗑️ Delete Selected")).toBeInTheDocument();
    });

    it('clears markers with "✕ Clear Markers" button', () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 10,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));
      fireEvent.click(screen.getByText("✕ Clear Markers"));

      expect(screen.getByText(/Start:/)).toHaveTextContent("—");
      expect(screen.getByText(/End:/)).toHaveTextContent("—");
    });
  });

  /* ── cut actions ───────────────────────────────────── */
  describe("cut actions", () => {
    it("shows cut buttons only when both markers are set", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 5,
      });
      fireEvent.loadedMetadata(video);

      expect(screen.queryByText("✂️ Keep Selected")).not.toBeInTheDocument();
      expect(screen.queryByText("🗑️ Delete Selected")).not.toBeInTheDocument();

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      expect(screen.getByText("✂️ Keep Selected")).toBeInTheDocument();
      expect(screen.getByText("🗑️ Delete Selected")).toBeInTheDocument();
    });

    it('"Delete Selected" adds a cut for the selection and clears markers', async () => {
      const onChange = vi.fn();
      const { container } = render(
        <VideoCutter src="test.mp4" onCutsChange={onChange} />,
      );
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 5,
      });
      fireEvent.loadedMetadata(video);

      // Set start marker at 5s
      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));

      // Change currentTime & set end marker at 10s
      Object.defineProperty(video, "currentTime", {
        value: 10,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));
      onChange.mockClear();

      fireEvent.click(screen.getByText("🗑️ Delete Selected"));

      await waitFor(() => {
        expect(onChange).toHaveBeenCalled();
      });
      const cuts = onChange.mock.calls[0][0] as CutInterval[];
      expect(cuts).toHaveLength(1);
      expect(cuts[0].startMs).toBe(5_000);
      expect(cuts[0].endMs).toBe(10_000);
      expect(screen.getByText(/Start:/)).toHaveTextContent("—");
    });

    it('"Keep Selected" adds cuts [0, start] and [end, duration]', async () => {
      const onChange = vi.fn();
      const { container } = render(
        <VideoCutter src="test.mp4" onCutsChange={onChange} />,
      );
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 5,
      });
      fireEvent.loadedMetadata(video);

      // Set start=5s
      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));

      // Set end=10s
      Object.defineProperty(video, "currentTime", {
        value: 10,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      onChange.mockClear();
      fireEvent.click(screen.getByText("✂️ Keep Selected"));

      await waitFor(() => {
        expect(onChange).toHaveBeenCalled();
      });
      const cuts = onChange.mock.calls[0][0] as CutInterval[];
      expect(cuts).toHaveLength(2);
      expect(cuts[0].startMs).toBe(0);
      expect(cuts[0].endMs).toBe(5_000);
      expect(cuts[1].startMs).toBe(10_000);
      expect(cuts[1].endMs).toBe(VIDEO_DURATION_SEC * 1000);
    });

    it('"Keep Selected" with start=0 does not add a leading cut', async () => {
      const onChange = vi.fn();
      const { container } = render(
        <VideoCutter src="test.mp4" onCutsChange={onChange} />,
      );
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 0,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));

      Object.defineProperty(video, "currentTime", {
        value: 10,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));
      onChange.mockClear();

      fireEvent.click(screen.getByText("✂️ Keep Selected"));

      await waitFor(() => {
        expect(onChange).toHaveBeenCalled();
      });
      const cuts = onChange.mock.calls[0][0] as CutInterval[];
      expect(cuts).toHaveLength(1);
      expect(cuts[0].startMs).toBe(10_000);
      expect(cuts[0].endMs).toBe(VIDEO_DURATION_SEC * 1000);
    });
  });

  /* ── cuts list ─────────────────────────────────────── */
  describe("cuts list", () => {
    it("displays scheduled cuts", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      expect(screen.getByText("Scheduled Cuts (1)")).toBeInTheDocument();
    });

    it('"Clear All" removes all cuts', async () => {
      const onChange = vi.fn();
      const { ref } = setup({ onCutsChange: onChange });
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      fireEvent.click(screen.getByText("Clear All"));

      await waitFor(() => {
        expect(ref.current!.getCuts()).toEqual([]);
      });
    });
  });

  /* ── keyboard shortcuts ────────────────────────────── */
  describe("keyboard shortcuts", () => {
    it('"I" sets start marker from current time', () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 25,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.keyDown(window, { key: "I" });

      expect(screen.getByText(/Start:/)).toHaveTextContent("0:25.000");
    });

    it('"i" (lowercase) also works for start marker', () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 25,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.keyDown(window, { key: "i" });

      expect(screen.getByText(/Start:/)).toHaveTextContent("0:25.000");
    });

    it('"O" sets end marker from current time', () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 33,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.keyDown(window, { key: "O" });

      expect(screen.getByText(/End:/)).toHaveTextContent("0:33.000");
    });

    it('"D" deletes selected interval', async () => {
      const onChange = vi.fn();
      const { container } = render(
        <VideoCutter src="test.mp4" onCutsChange={onChange} />,
      );
      const video = mockVideo(container, { duration: VIDEO_DURATION_SEC });
      fireEvent.loadedMetadata(video);

      // Set markers
      Object.defineProperty(video, "currentTime", {
        value: 5,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 10,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));
      onChange.mockClear();

      fireEvent.keyDown(window, { key: "D" });

      await waitFor(() => {
        expect(onChange).toHaveBeenCalled();
      });
      const cuts = onChange.mock.calls[0][0] as CutInterval[];
      expect(cuts).toHaveLength(1);
      expect(cuts[0].startMs).toBe(5_000);
      expect(cuts[0].endMs).toBe(10_000);
    });

    it('"K" keeps selected interval', async () => {
      const onChange = vi.fn();
      const { container } = render(
        <VideoCutter src="test.mp4" onCutsChange={onChange} />,
      );
      const video = mockVideo(container, { duration: VIDEO_DURATION_SEC });
      fireEvent.loadedMetadata(video);

      Object.defineProperty(video, "currentTime", {
        value: 5,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 10,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));
      onChange.mockClear();

      fireEvent.keyDown(window, { key: "K" });

      await waitFor(() => {
        expect(onChange).toHaveBeenCalled();
      });
      const cuts = onChange.mock.calls[0][0] as CutInterval[];
      expect(cuts).toHaveLength(2);
    });

    it('"Escape" clears markers', () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 10,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      fireEvent.keyDown(window, { key: "Escape" });

      expect(screen.getByText(/Start:/)).toHaveTextContent("—");
      expect(screen.getByText(/End:/)).toHaveTextContent("—");
    });

    it('"Shift+Delete" clears all cuts', async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      fireEvent.keyDown(window, { key: "Delete", shiftKey: true });

      await waitFor(() => {
        expect(ref.current!.getCuts()).toEqual([]);
      });
    });

    it("does nothing for unrelated keys", async () => {
      const onChange = vi.fn();
      const { ref } = setup({ onCutsChange: onChange });
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      onChange.mockClear();

      fireEvent.keyDown(window, { key: "x" });

      // Ensure no state updates happened
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  /* ── marker drag interaction ────────────────────────── */
  describe("marker drag interaction", () => {
    const TRACK_WIDTH = 1000; // px — mocked getBoundingClientRect

    /**
     * Mock the timeline track's getBoundingClientRect so
     * timeFromPointerEvent can compute times from clientX.
     */
    function mockTrackRect(
      container: HTMLElement,
      width: number = TRACK_WIDTH,
    ) {
      const track = container.querySelector<HTMLElement>(
        '[data-testid="timeline-track"]',
      )!;
      track.getBoundingClientRect = () =>
        ({
          left: 0,
          top: 0,
          right: width,
          bottom: 50,
          width,
          height: 40,
          x: 0,
          y: 0,
          toJSON: () => {},
        }) as DOMRect;
      return track;
    }

    it("dragging start marker updates its position", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 3,
      });
      fireEvent.loadedMetadata(video);

      // Set start=3s, end=95s (far enough so 50s isn't clamped)
      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 95,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      const track = mockTrackRect(container);
      const startHandle = screen.getByTestId("marker-start");

      // Drag to 50% of track width → 50s
      fireEvent.mouseDown(startHandle);
      fireEvent.mouseMove(track, { clientX: 500 });
      fireEvent.mouseUp(track);

      expect(screen.getByText(/Start:/)).toHaveTextContent("0:50.000");
      // End should still be at original value
      expect(screen.getByText(/End:/)).toHaveTextContent("1:35.000");
    });

    it("dragging end marker updates its position", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 3,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 8,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      const track = mockTrackRect(container);
      const endHandle = screen.getByTestId("marker-end");

      // Drag to 80% of track width → 80s → "1:20.000"
      fireEvent.mouseDown(endHandle);
      fireEvent.mouseMove(track, { clientX: 800 });
      fireEvent.mouseUp(track);

      expect(screen.getByText(/End:/)).toHaveTextContent("1:20.000");
      // Start should still be 0:03.000
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:03.000");
    });

    it("start marker is clamped to not exceed end marker", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 3,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 8,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      const track = mockTrackRect(container);
      const startHandle = screen.getByTestId("marker-start");

      // Try to drag start past end (clientX=900 → 90s, clamped to 8s)
      fireEvent.mouseDown(startHandle);
      fireEvent.mouseMove(track, { clientX: 900 });
      fireEvent.mouseUp(track);

      // Should be clamped to end marker value (8s)
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:08.000");
    });

    it("end marker is clamped to not go before start marker", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 3,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 8,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      const track = mockTrackRect(container);
      const endHandle = screen.getByTestId("marker-end");

      // Try to drag end before start (clientX=10 → 1s, clamped to 3s)
      fireEvent.mouseDown(endHandle);
      fireEvent.mouseMove(track, { clientX: 10 });
      fireEvent.mouseUp(track);

      // Should be clamped to start marker value (3s)
      expect(screen.getByText(/End:/)).toHaveTextContent("0:03.000");
    });

    it("dragging start marker works with only one marker (no end marker)", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 5,
      });
      fireEvent.loadedMetadata(video);

      // Set only start marker
      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));

      const track = mockTrackRect(container);
      const startHandle = screen.getByTestId("marker-start");

      // Drag to 60% of track width → 60s → "1:00.000"
      fireEvent.mouseDown(startHandle);
      fireEvent.mouseMove(track, { clientX: 600 });
      fireEvent.mouseUp(track);

      expect(screen.getByText(/Start:/)).toHaveTextContent("1:00.000");
    });

    it("mouse up on track stops dragging (next mousemove is ignored)", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 5,
      });
      fireEvent.loadedMetadata(video);

      // Set start=5s, end=95s (far enough so 40s isn't clamped)
      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 95,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      const track = mockTrackRect(container);
      const startHandle = screen.getByTestId("marker-start");

      // Start drag
      fireEvent.mouseDown(startHandle);
      fireEvent.mouseMove(track, { clientX: 400 });

      // End drag via mouseUp
      fireEvent.mouseUp(track);

      // This mousemove should be ignored
      fireEvent.mouseMove(track, { clientX: 700 });

      // Position should be from the first drag (40s), not the second (70s)
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:40.000");
    });

    it("mouse leave on track also stops dragging", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 5,
      });
      fireEvent.loadedMetadata(video);

      // Set start=5s, end=95s (far enough so 30s isn't clamped)
      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 95,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      const track = mockTrackRect(container);
      const startHandle = screen.getByTestId("marker-start");

      fireEvent.mouseDown(startHandle);
      fireEvent.mouseMove(track, { clientX: 300 });

      // Mouse leaves the track
      fireEvent.mouseLeave(track);

      // This mousemove should be ignored
      fireEvent.mouseMove(track, { clientX: 800 });

      expect(screen.getByText(/Start:/)).toHaveTextContent("0:30.000");
    });

    it("clicking track sets markers (not drag) when handle was not mousedowned", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 0,
      });
      fireEvent.loadedMetadata(video);

      const track = mockTrackRect(container);

      // Click at 25% of track width → 25s
      fireEvent.click(track, { clientX: 250 });

      expect(screen.getByText(/Start:/)).toHaveTextContent("0:25.000");

      // Click at 60% of track width → 60s → "1:00.000" (sets end marker)
      fireEvent.click(track, { clientX: 600 });

      expect(screen.getByText(/End:/)).toHaveTextContent("1:00.000");
    });

    it("clicking on marker handle does not trigger track click (e.target guard)", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 5,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 10,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      // Click on the start marker handle
      const startHandle = screen.getByTestId("marker-start");
      fireEvent.click(startHandle);

      // Markers should remain unchanged because handleTrackClick
      // checks e.target === trackRef.current
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:05.000");
      expect(screen.getByText(/End:/)).toHaveTextContent("0:10.000");
    });

    it("progresses marker time incrementally during drag (multiple mousemove events)", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 3,
      });
      fireEvent.loadedMetadata(video);

      // Set start=3s, end=95s (far enough so 10s/30s/50s aren't clamped)
      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 95,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      const track = mockTrackRect(container);
      const startHandle = screen.getByTestId("marker-start");

      // Start drag
      fireEvent.mouseDown(startHandle);

      // Move in steps
      fireEvent.mouseMove(track, { clientX: 100 }); // 10s
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:10.000");

      fireEvent.mouseMove(track, { clientX: 300 }); // 30s
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:30.000");

      fireEvent.mouseMove(track, { clientX: 500 }); // 50s
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:50.000");

      // End drag
      fireEvent.mouseUp(track);
    });

    it("mousedown is exclusive to the target handle (other handle not moved)", async () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 3,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 8,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      const track = mockTrackRect(container);
      const startHandle = screen.getByTestId("marker-start");

      // mousedown on start, mousemove on track
      fireEvent.mouseDown(startHandle);
      fireEvent.mouseMove(track, { clientX: 700 }); // 70s, clamped to 8s
      fireEvent.mouseUp(track);

      // Start should have moved, end should be unchanged
      expect(screen.getByText(/End:/)).toHaveTextContent("0:08.000");
    });
  });

  /* ── undo / redo ──────────────────────────────────── */
  describe("undo / redo", () => {
    it("undo restores previous state after addCut", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      expect(ref.current!.getCuts()).toHaveLength(1);

      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.getCuts()).toEqual([]);
    });

    it("redo restores state after undo", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.getCuts()).toEqual([]);

      await act(async () => {
        ref.current!.redo();
      });
      expect(ref.current!.getCuts()).toEqual([sampleCut]);
    });

    it("undo after removeCut", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      await act(async () => {
        ref.current!.removeCut("cut-a");
      });
      expect(ref.current!.getCuts()).toEqual([]);

      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.getCuts()).toEqual([sampleCut]);
    });

    it("undo after clearCuts", async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
        ref.current!.addCut({ id: "b", startMs: 0, endMs: 1_000 });
      });
      expect(ref.current!.getCuts()).toHaveLength(2);

      await act(async () => {
        ref.current!.clearCuts();
      });
      expect(ref.current!.getCuts()).toEqual([]);

      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.getCuts()).toHaveLength(2);
    });

    it("canUndo returns true/false correctly", async () => {
      const { ref } = setup();
      expect(ref.current!.canUndo()).toBe(false);

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      expect(ref.current!.canUndo()).toBe(true);

      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.canUndo()).toBe(false);
    });

    it("canRedo returns true/false correctly", async () => {
      const { ref } = setup();
      expect(ref.current!.canRedo()).toBe(false);

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      expect(ref.current!.canRedo()).toBe(false);

      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.canRedo()).toBe(true);

      await act(async () => {
        ref.current!.redo();
      });
      expect(ref.current!.canRedo()).toBe(false);
    });

    it("multiple operations: add → add → undo → undo → empty", async () => {
      const { ref } = setup();
      const cutB: CutInterval = { id: "b", startMs: 10_000, endMs: 20_000 };

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      await act(async () => {
        ref.current!.addCut(cutB);
      });
      expect(ref.current!.getCuts()).toHaveLength(2);

      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.getCuts()).toEqual([sampleCut]);

      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.getCuts()).toEqual([]);
    });

    it("new cut after undo truncates redo history", async () => {
      const { ref } = setup();
      const cutB: CutInterval = { id: "b", startMs: 10_000, endMs: 20_000 };

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.canRedo()).toBe(true);

      // New operation after undo
      await act(async () => {
        ref.current!.addCut(cutB);
      });

      // Redo should no longer be available
      expect(ref.current!.canRedo()).toBe(false);

      // The new cut should be present
      expect(ref.current!.getCuts()).toEqual([cutB]);

      // Undo should still work
      await act(async () => {
        ref.current!.undo();
      });
      expect(ref.current!.getCuts()).toEqual([]);
    });

    it('Ctrl+Z triggers undo', async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      fireEvent.keyDown(window, {
        key: "z",
        ctrlKey: true,
      });

      await waitFor(() => {
        expect(ref.current!.getCuts()).toEqual([]);
      });
    });

    it('Ctrl+Shift+Z triggers redo', async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      await act(async () => {
        ref.current!.undo();
      });

      fireEvent.keyDown(window, {
        key: "z",
        ctrlKey: true,
        shiftKey: true,
      });

      await waitFor(() => {
        expect(ref.current!.getCuts()).toEqual([sampleCut]);
      });
    });

    it('Ctrl+Z does nothing when no history', async () => {
      const { ref } = setup();
      const before = ref.current!.getCuts();

      fireEvent.keyDown(window, {
        key: "z",
        ctrlKey: true,
      });

      expect(ref.current!.getCuts()).toEqual(before);
    });

    it('Ctrl+Shift+Z does nothing when no redo available', async () => {
      const { ref } = setup();

      fireEvent.keyDown(window, {
        key: "z",
        ctrlKey: true,
        shiftKey: true,
      });

      // Should remain empty
      expect(ref.current!.getCuts()).toEqual([]);
    });

    it('Ctrl+Y triggers redo', async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      await act(async () => {
        ref.current!.undo();
      });

      fireEvent.keyDown(window, { key: "y", ctrlKey: true });

      await waitFor(() => {
        expect(ref.current!.getCuts()).toEqual([sampleCut]);
      });
    });

    it('Meta+Z (Mac Cmd) also triggers undo', async () => {
      const { ref } = setup();
      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      fireEvent.keyDown(window, {
        key: "z",
        metaKey: true,
      });

      await waitFor(() => {
        expect(ref.current!.getCuts()).toEqual([]);
      });
    });
  });

  /* ── snapping ──────────────────────────────────────── */
  describe("snapping (snapInterval=500)", () => {
    const TRACK_WIDTH = 1000;

    function mockTrackRect(container: HTMLElement) {
      const track = container.querySelector<HTMLElement>(
        '[data-testid="timeline-track"]',
      )!;
      track.getBoundingClientRect = () =>
        ({
          left: 0,
          top: 0,
          right: TRACK_WIDTH,
          bottom: 50,
          width: TRACK_WIDTH,
          height: 40,
          x: 0,
          y: 0,
          toJSON: () => {},
        }) as DOMRect;
      return track;
    }

    it("click on timeline snaps to nearest 500ms", () => {
      // 12.7s → 12.500, 22.3s → 22.500, etc.
      const { container } = render(
        <VideoCutter src="test.mp4" snapInterval={500} />,
      );
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 0,
      });
      fireEvent.loadedMetadata(video);

      const track = mockTrackRect(container);

      // 12.7% of 100s = 12.7s → snap to 12.5s = 12.500
      fireEvent.click(track, { clientX: 127 });
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:12.500");

      // 22.3% of 100s = 22.3s → snap to 22.5s = 22.500
      fireEvent.click(track, { clientX: 223 });
      expect(screen.getByText(/End:/)).toHaveTextContent("0:22.500");
    });

    it("drag on timeline snaps to nearest 500ms", () => {
      const { container } = render(
        <VideoCutter src="test.mp4" snapInterval={500} />,
      );
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 5,
      });
      fireEvent.loadedMetadata(video);

      fireEvent.click(screen.getByText("⏺ Set Start @ Current"));
      Object.defineProperty(video, "currentTime", {
        value: 95,
        configurable: true,
        writable: true,
      });
      fireEvent.click(screen.getByText("⏺ Set End @ Current"));

      const track = mockTrackRect(container);
      const startHandle = screen.getByTestId("marker-start");

      // 37.3% of 100s = 37.3s → snap to 37.5s
      fireEvent.mouseDown(startHandle);
      fireEvent.mouseMove(track, { clientX: 373 });
      fireEvent.mouseUp(track);

      expect(screen.getByText(/Start:/)).toHaveTextContent("0:37.500");
    });

    it("keyboard shortcut snaps to nearest 500ms", () => {
      const { container } = render(
        <VideoCutter src="test.mp4" snapInterval={500} />,
      );
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 18.7, // 18.7s → snap to 18.5s
      });
      fireEvent.loadedMetadata(video);

      fireEvent.keyDown(window, { key: "I" });

      expect(screen.getByText(/Start:/)).toHaveTextContent("0:18.500");
    });

    it("default snapInterval=0 means no snapping", () => {
      const { container } = render(<VideoCutter src="test.mp4" />);
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 0,
      });
      fireEvent.loadedMetadata(video);

      const track = container.querySelector<HTMLElement>(
        '[data-testid="timeline-track"]',
      )!;
      track.getBoundingClientRect = () =>
        ({
          left: 0,
          top: 0,
          right: 1000,
          bottom: 50,
          width: 1000,
          height: 40,
          x: 0,
          y: 0,
          toJSON: () => {},
        }) as DOMRect;

      // 12.7% of 100s = 12.7s → no snap, stays at 12.7s
      fireEvent.click(track, { clientX: 127 });
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:12.700");
    });

    it("snapInterval snaps to exact values (0, 500, 1000, …)", () => {
      const { container } = render(
        <VideoCutter src="test.mp4" snapInterval={500} />,
      );
      const video = mockVideo(container, {
        duration: VIDEO_DURATION_SEC,
        currentTime: 0,
      });
      fireEvent.loadedMetadata(video);

      const track = container.querySelector<HTMLElement>(
        '[data-testid="timeline-track"]',
      )!;
      track.getBoundingClientRect = () =>
        ({
          left: 0,
          top: 0,
          right: 1000,
          bottom: 50,
          width: 1000,
          height: 40,
          x: 0,
          y: 0,
          toJSON: () => {},
        }) as DOMRect;

      // 0.49% of 100s = 0.49s → snap to 0.5s = 0.500
      fireEvent.click(track, { clientX: 4.9 });
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:00.500");

      // 0.01% of 100s = 0.01s → snap to 0.0s = 0.000.
      // Since this is before start, placeMarkerAtClientX swaps:
      // start becomes 0.000, end becomes 0.500
      fireEvent.click(track, { clientX: 0.1 });
      expect(screen.getByText(/End:/)).toHaveTextContent("0:00.500");
      expect(screen.getByText(/Start:/)).toHaveTextContent("0:00.000");
    });
  });

  /* ── playback skipping ─────────────────────────────── */
  describe("playback skipping", () => {
    it("does not skip if no cuts overlap current position", async () => {
      const { video, ref } = setup();
      await act(async () => {
        ref.current!.addCut({ id: "c1", startMs: 10_000, endMs: 20_000 });
      });

      // Seek to 50s (outside cut)
      video.currentTime = 50;
      Object.defineProperty(video, "seeking", {
        value: false,
        configurable: true,
      });

      await act(async () => {
        fireEvent.timeUpdate(video);
      });

      // Should still be at 50s (no skip)
      expect(video.currentTime).toBe(50);
    });

    it("skips to end of cut when playback enters a cut interval", async () => {
      const { video, ref } = setup();
      await act(async () => {
        ref.current!.addCut({ id: "c1", startMs: 10_000, endMs: 20_000 });
      });

      // Place playback at 15s (inside cut)
      video.currentTime = 15;
      Object.defineProperty(video, "seeking", {
        value: false,
        configurable: true,
      });

      await act(async () => {
        fireEvent.timeUpdate(video);
      });

      // Should have skipped to 20s
      expect(video.currentTime).toBe(20);
    });

    it("does not skip when user is seeking (el.seeking === true)", async () => {
      const { video, ref } = setup();
      await act(async () => {
        ref.current!.addCut({ id: "c1", startMs: 10_000, endMs: 20_000 });
      });

      video.currentTime = 15;
      Object.defineProperty(video, "seeking", {
        value: true,
        configurable: true,
      });

      await act(async () => {
        fireEvent.timeUpdate(video);
      });

      // Should NOT skip
      expect(video.currentTime).toBe(15);
    });
  });

  /* ── undo / redo UI buttons ────────────────────────── */
  describe("undo / redo UI (showUndoRedo prop)", () => {
    it("is hidden by default (showUndoRedo not passed)", () => {
      render(<VideoCutter src="test.mp4" />);
      expect(screen.queryByText("↩ Undo")).not.toBeInTheDocument();
      expect(screen.queryByText("↪ Redo")).not.toBeInTheDocument();
    });

    it("is hidden when showUndoRedo={false}", () => {
      render(<VideoCutter src="test.mp4" showUndoRedo={false} />);
      expect(screen.queryByText("↩ Undo")).not.toBeInTheDocument();
      expect(screen.queryByText("↪ Redo")).not.toBeInTheDocument();
    });

    it("is visible when showUndoRedo={true}", () => {
      render(<VideoCutter src="test.mp4" showUndoRedo />);
      expect(screen.getByText("↩ Undo")).toBeInTheDocument();
      expect(screen.getByText("↪ Redo")).toBeInTheDocument();
    });

    it("both buttons are disabled initially (empty history)", () => {
      render(<VideoCutter src="test.mp4" showUndoRedo />);
      expect(screen.getByText("↩ Undo")).toBeDisabled();
      expect(screen.getByText("↪ Redo")).toBeDisabled();
    });

    it("undo becomes enabled after a cut is added, redo still disabled", async () => {
      const ref = createRef<VideoCutterHandle>();
      const { container } = render(
        <VideoCutter src="test.mp4" ref={ref} showUndoRedo />,
      );
      mockVideo(container, { duration: VIDEO_DURATION_SEC });
      fireEvent.loadedMetadata(container.querySelector("video")!);

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      expect(screen.getByText("↩ Undo")).toBeEnabled();
      expect(screen.getByText("↪ Redo")).toBeDisabled();
    });

    it("undo reverts the cut, redo becomes enabled", async () => {
      const ref = createRef<VideoCutterHandle>();
      const { container } = render(
        <VideoCutter src="test.mp4" ref={ref} showUndoRedo />,
      );
      mockVideo(container, { duration: VIDEO_DURATION_SEC });
      fireEvent.loadedMetadata(container.querySelector("video")!);

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });
      expect(ref.current!.getCuts()).toHaveLength(1);

      // Click undo
      await act(async () => {
        fireEvent.click(screen.getByText("↩ Undo"));
      });
      expect(ref.current!.getCuts()).toEqual([]);
      expect(screen.getByText("↩ Undo")).toBeDisabled();
      expect(screen.getByText("↪ Redo")).toBeEnabled();
    });

    it("redo restores the cut after undo", async () => {
      const ref = createRef<VideoCutterHandle>();
      const { container } = render(
        <VideoCutter src="test.mp4" ref={ref} showUndoRedo />,
      );
      mockVideo(container, { duration: VIDEO_DURATION_SEC });
      fireEvent.loadedMetadata(container.querySelector("video")!);

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      await act(async () => {
        fireEvent.click(screen.getByText("↩ Undo"));
      });
      expect(ref.current!.getCuts()).toEqual([]);

      await act(async () => {
        fireEvent.click(screen.getByText("↪ Redo"));
      });
      expect(ref.current!.getCuts()).toEqual([sampleCut]);
      expect(screen.getByText("↩ Undo")).toBeEnabled();
      expect(screen.getByText("↪ Redo")).toBeDisabled();
    });
  });

  /* ── export ──────────────────────────────────────────── */
  describe("export (showExport prop)", () => {
    it("is hidden by default", () => {
      render(<VideoCutter src="test.mp4" />);
      expect(
        screen.queryByText("📋 Export Cuts as JSON"),
      ).not.toBeInTheDocument();
    });

    it("is hidden when showExport={false}", () => {
      render(<VideoCutter src="test.mp4" showExport={false} />);
      expect(
        screen.queryByText("📋 Export Cuts as JSON"),
      ).not.toBeInTheDocument();
    });

    it("is visible when showExport={true}", () => {
      render(<VideoCutter src="test.mp4" showExport />);
      expect(
        screen.getByText("📋 Export Cuts as JSON"),
      ).toBeInTheDocument();
    });

    it("export button is disabled when cuts are empty", () => {
      render(<VideoCutter src="test.mp4" showExport />);
      expect(
        screen.getByText("📋 Export Cuts as JSON"),
      ).toBeDisabled();
    });

    it("clicking export shows JSON preview with cuts data", async () => {
      const ref = createRef<VideoCutterHandle>();
      const { container } = render(
        <VideoCutter src="test.mp4" ref={ref} showExport />,
      );
      const video = mockVideo(container, { duration: VIDEO_DURATION_SEC });
      fireEvent.loadedMetadata(video);

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      fireEvent.click(screen.getByText("📋 Export Cuts as JSON"));

      // Check that the JSON preview is shown
      expect(screen.getByText("Export JSON")).toBeInTheDocument();
      // The JSON should contain the cut data
      expect(screen.getByText(/cut-a/)).toBeInTheDocument();
    });

    it("copy to clipboard button is visible after export", async () => {
      const ref = createRef<VideoCutterHandle>();
      const { container } = render(
        <VideoCutter src="test.mp4" ref={ref} showExport />,
      );
      mockVideo(container, { duration: VIDEO_DURATION_SEC });
      fireEvent.loadedMetadata(container.querySelector("video")!);

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      fireEvent.click(screen.getByText("📋 Export Cuts as JSON"));

      expect(screen.getByText("📄 Copy to clipboard")).toBeInTheDocument();
    });

    it("export button becomes disabled after all cuts are removed", async () => {
      const ref = createRef<VideoCutterHandle>();
      const { container } = render(
        <VideoCutter src="test.mp4" ref={ref} showExport />,
      );
      mockVideo(container, { duration: VIDEO_DURATION_SEC });
      fireEvent.loadedMetadata(container.querySelector("video")!);

      await act(async () => {
        ref.current!.addCut(sampleCut);
      });

      // Button should be enabled
      expect(screen.getByText("📋 Export Cuts as JSON")).toBeEnabled();

      // Clear cuts
      await act(async () => {
        ref.current!.clearCuts();
      });

      // Button should be disabled when no cuts
      expect(screen.getByText("📋 Export Cuts as JSON")).toBeDisabled();
    });
  });
});

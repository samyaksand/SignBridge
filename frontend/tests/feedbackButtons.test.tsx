import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PreferencesProvider } from '@/lib/context/PreferencesContext';
import { FeedbackButtons } from '@/components/isl/FeedbackButtons';

function renderButtons(itemId = 'test-item') {
  return render(
    <PreferencesProvider>
      <FeedbackButtons itemId={itemId} />
    </PreferencesProvider>
  );
}

describe('FeedbackButtons', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('renders both feedback buttons', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ understood: 0, not_this: 0 }) })
    );
    renderButtons();
    expect(screen.getByRole('button', { name: /Understood/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Not this one/i })).toBeInTheDocument();
  });

  it('calls the feedback endpoint on click and shows the returned count', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ understood: 0, not_this: 0 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ understood: 1, not_this: 0 }) });
    vi.stubGlobal('fetch', fetchMock);

    renderButtons('word-1');
    fireEvent.click(screen.getByRole('button', { name: /Understood/i }));

    await waitFor(() => {
      expect(screen.getByText(/1 understood this, 0 did not/i)).toBeInTheDocument();
    });

    const postCall = fetchMock.mock.calls.find((call) => call[1]?.method === 'POST');
    expect(postCall).toBeDefined();
    expect(JSON.parse(postCall![1].body)).toEqual({ item_id: 'word-1', result: 'understood' });
  });

  it('handles a failed request without changing the displayed count', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ understood: 2, not_this: 1 }) })
      .mockResolvedValueOnce({ ok: false });
    vi.stubGlobal('fetch', fetchMock);

    renderButtons('word-2');
    await waitFor(() => {
      expect(screen.getByText(/2 understood this, 1 did not/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Not this one/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Try again/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/2 understood this, 1 did not/i)).not.toBeInTheDocument();
  });

  it('disables both buttons after a vote is recorded', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ understood: 0, not_this: 0 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ understood: 1, not_this: 0 }) });
    vi.stubGlobal('fetch', fetchMock);

    renderButtons('word-3');
    fireEvent.click(screen.getByRole('button', { name: /Understood/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Understood/i })).toBeDisabled();
    });
    expect(screen.getByRole('button', { name: /Not this one/i })).toBeDisabled();
  });

  it('remembers a previous vote across remounts via localStorage', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ understood: 0, not_this: 0 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ understood: 1, not_this: 0 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ understood: 1, not_this: 0 }) });
    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = renderButtons('word-4');
    fireEvent.click(screen.getByRole('button', { name: /Understood/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Understood/i })).toBeDisabled();
    });
    unmount();

    renderButtons('word-4');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Understood/i })).toBeDisabled();
    });
  });
});

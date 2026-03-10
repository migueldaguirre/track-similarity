import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  CircularProgress,
  Container,
  Pagination,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import Papa from 'papaparse';
import FilterPanel from './components/FilterPanel';
import TrackList from './components/TrackList';

const AUDIO_FEATURE_KEYS = [
  'danceability',
  'energy',
  'speechiness',
  'acousticness',
  'instrumentalness',
  'liveness',
  'valence',
];

const NUMERIC_FIELDS = [
  'popularity',
  'danceability',
  'energy',
  'speechiness',
  'acousticness',
  'instrumentalness',
  'liveness',
  'valence',
  'tempo',
  'mode',
];

const REQUIRED_COLUMNS = [
  'track_id',
  'artists',
  'album_name',
  'track_name',
  'popularity',
  'danceability',
  'energy',
  'speechiness',
  'acousticness',
  'instrumentalness',
  'liveness',
  'valence',
  'tempo',
  'mode',
  'track_genre',
];

const DEFAULT_TEMPO_BOUNDS = { min: 40, max: 220 };
const RANGE_FILTER_KEYS = [...AUDIO_FEATURE_KEYS, 'tempo'];
const DEFAULT_PLAYER_URI = 'spotify:track:11dFghVXANMlKmJXsNCbNl';
const LOVED_TRACKS_STORAGE_KEY = 'spotify_navigator_loved_tracks';
const RESULTS_PAGE_SIZE = 20;
const FEATURE_WINDOW = 0.1;
const TEMPO_WINDOW_PERCENT = 0.15;

function buildDefaultFilters(tempoBounds = DEFAULT_TEMPO_BOUNDS) {
  return {
    genre: 'all',
    mode: 'any',
    danceability: [0, 1],
    energy: [0, 1],
    speechiness: [0, 1],
    acousticness: [0, 1],
    instrumentalness: [0, 1],
    liveness: [0, 1],
    valence: [0, 1],
    tempo: [tempoBounds.min, tempoBounds.max],
  };
}

function cloneFilters(filters) {
  const next = { ...filters };
  for (const key of RANGE_FILTER_KEYS) {
    next[key] = [...filters[key]];
  }
  return next;
}

function filtersAreEqual(a, b) {
  if (a.genre !== b.genre || a.mode !== b.mode) {
    return false;
  }

  for (const key of RANGE_FILTER_KEYS) {
    if (a[key][0] !== b[key][0] || a[key][1] !== b[key][1]) {
      return false;
    }
  }

  return true;
}

function parseNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeTrackRow(row) {
  const rowId = row.track_id ? String(row.track_id).trim() : '';
  if (!rowId) {
    return { track: null, error: 'missing track_id' };
  }

  const normalized = {
    track_id: rowId,
    artists: row.artists || '',
    album_name: row.album_name || '',
    track_name: row.track_name || '',
    track_genre: (row.track_genre || '').trim(),
  };

  for (const field of NUMERIC_FIELDS) {
    const value = parseNumber(row[field]);
    if (value === null) {
      return { track: null, error: `invalid numeric "${field}"` };
    }
    normalized[field] = value;
  }

  if (normalized.mode !== 0 && normalized.mode !== 1) {
    return { track: null, error: 'mode must be 0 or 1' };
  }

  return { track: normalized, error: null };
}

function normalizeTextKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function getDuplicateKey(track) {
  return [
    normalizeTextKey(track.artists),
    normalizeTextKey(track.track_name),
    normalizeTextKey(track.album_name),
  ].join('|');
}

function dedupeTracks(tracks) {
  const byKey = new Map();

  for (const track of tracks) {
    const key = getDuplicateKey(track);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, track);
      continue;
    }

    if (track.popularity > existing.popularity) {
      byKey.set(key, track);
      continue;
    }

    if (track.popularity === existing.popularity && track.track_id.localeCompare(existing.track_id) < 0) {
      byKey.set(key, track);
    }
  }

  return Array.from(byKey.values());
}

function formatArtists(artists) {
  return (artists || '').split(';').map((part) => part.trim()).filter(Boolean).join(', ');
}

function controllerCall(controller, methodName, ...args) {
  const method = controller?.[methodName];
  if (typeof method !== 'function') {
    return;
  }
  return method(...args);
}

function loadLovedTracksFromStorage() {
  if (typeof window === 'undefined') {
    return {};
  }

  try {
    const raw = window.localStorage.getItem(LOVED_TRACKS_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundToSecondDecimal(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export default function App() {
  const [allTracks, setAllTracks] = useState([]);
  const [genres, setGenres] = useState([]);
  const [tempoBounds, setTempoBounds] = useState(DEFAULT_TEMPO_BOUNDS);
  const [draftFilters, setDraftFilters] = useState(buildDefaultFilters());
  const [appliedFilters, setAppliedFilters] = useState(buildDefaultFilters());

  const [tracks, setTracks] = useState([]);
  const [totalMatching, setTotalMatching] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [lovedTracksById, setLovedTracksById] = useState(loadLovedTracksFromStorage);

  const [loadingMetadata, setLoadingMetadata] = useState(false);
  const [loadingResults, setLoadingResults] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [warningMessage, setWarningMessage] = useState('');
  const [activeTab, setActiveTab] = useState('results');
  const [iframeApiLoaded, setIframeApiLoaded] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [playerError, setPlayerError] = useState('');
  const [activeTrackId, setActiveTrackId] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playerTrack, setPlayerTrack] = useState(null);

  const playerHostRef = useRef(null);
  const spotifyControllerRef = useRef(null);

  const loading = loadingMetadata || loadingResults;
  const hasPendingChanges = useMemo(() => !filtersAreEqual(draftFilters, appliedFilters), [draftFilters, appliedFilters]);

  const loadCsvData = useCallback(async () => {
    setLoadingMetadata(true);
    setErrorMessage('');
    setWarningMessage('');

    try {
      const response = await fetch('/dataset.csv');
      if (!response.ok) {
        throw new Error(`Unable to load /dataset.csv (HTTP ${response.status}).`);
      }

      const csvText = await response.text();
      const parsed = Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
      });

      const csvColumns = parsed.meta.fields || [];
      const missingColumns = REQUIRED_COLUMNS.filter((column) => !csvColumns.includes(column));
      if (missingColumns.length > 0) {
        throw new Error(`dataset.csv is missing required columns: ${missingColumns.join(', ')}`);
      }

      const warnings = [];
      if (parsed.errors.length > 0) {
        warnings.push(`CSV parser reported ${parsed.errors.length} warning(s).`);
      }

      const malformedExamples = [];
      let malformedCount = 0;
      const normalizedTracks = [];

      for (const [index, row] of (parsed.data || []).entries()) {
        const { track, error } = normalizeTrackRow(row);
        if (error) {
          malformedCount += 1;
          if (malformedExamples.length < 3) {
            malformedExamples.push(`row ${index + 2}: ${error}`);
          }
          continue;
        }
        normalizedTracks.push(track);
      }

      setAllTracks(normalizedTracks);
      setTotalMatching(0);
      setTracks([]);
      setCurrentPage(1);
      setGenres([]);
      setDataReady(false);

      if (normalizedTracks.length === 0) {
        warnings.push('dataset.csv loaded, but no valid rows were found.');
      }

      if (malformedCount > 0) {
        warnings.push(
          `Skipped ${malformedCount} malformed row(s). Examples: ${malformedExamples.join('; ')}`,
        );
      }

      const uniqueGenres = [...new Set(normalizedTracks.map((row) => row.track_genre).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b));
      setGenres(uniqueGenres);

      const tempoValues = normalizedTracks
        .map((row) => row.tempo)
        .filter((tempo) => Number.isFinite(tempo));

      let nextTempoBounds = DEFAULT_TEMPO_BOUNDS;
      if (tempoValues.length > 0) {
        let minTempo = tempoValues[0];
        let maxTempo = tempoValues[0];
        for (let i = 1; i < tempoValues.length; i += 1) {
          if (tempoValues[i] < minTempo) {
            minTempo = tempoValues[i];
          }
          if (tempoValues[i] > maxTempo) {
            maxTempo = tempoValues[i];
          }
        }
        nextTempoBounds = {
          min: Math.floor(minTempo),
          max: Math.ceil(maxTempo),
        };
      }

      setTempoBounds(nextTempoBounds);

      const resetFilters = buildDefaultFilters(nextTempoBounds);
      setDraftFilters(resetFilters);
      setAppliedFilters(cloneFilters(resetFilters));
      setDataReady(true);
      setWarningMessage(warnings.join(' '));
    } catch (error) {
      console.error(error);
      setAllTracks([]);
      setTracks([]);
      setCurrentPage(1);
      setGenres([]);
      setDataReady(false);
      setErrorMessage(error.message || 'Unable to load local dataset.csv.');
    } finally {
      setLoadingMetadata(false);
    }
  }, []);

  const applyLocalFilters = useCallback((filters) => {
    if (!dataReady) {
      return;
    }

    setLoadingResults(true);
    setErrorMessage('');

    try {
      const matching = allTracks.filter((track) => {
        if (filters.genre !== 'all' && track.track_genre !== filters.genre) {
          return false;
        }

        if (filters.mode !== 'any' && track.mode !== Number(filters.mode)) {
          return false;
        }

        for (const feature of AUDIO_FEATURE_KEYS) {
          const range = filters[feature];
          if (!Array.isArray(range) || range.length !== 2) {
            return false;
          }
          const [minValue, maxValue] = range[0] <= range[1] ? range : [range[1], range[0]];
          const value = track[feature];
          if (!Number.isFinite(value) || value < minValue || value > maxValue) {
            return false;
          }
        }

        const [minTempo, maxTempo] = filters.tempo[0] <= filters.tempo[1]
          ? filters.tempo
          : [filters.tempo[1], filters.tempo[0]];
        if (!Number.isFinite(track.tempo) || track.tempo < minTempo || track.tempo > maxTempo) {
          return false;
        }

        return true;
      });

      const dedupedMatching = dedupeTracks(matching);
      dedupedMatching.sort((a, b) => b.popularity - a.popularity || a.track_id.localeCompare(b.track_id));
      setTotalMatching(dedupedMatching.length);
      setTracks(dedupedMatching);
      setCurrentPage(1);
    } catch (error) {
      console.error(error);
      setTracks([]);
      setTotalMatching(0);
      setCurrentPage(1);
      setErrorMessage(error.message || 'Unable to filter local dataset.');
    } finally {
      setLoadingResults(false);
    }
  }, [allTracks, dataReady]);

  useEffect(() => {
    loadCsvData();
  }, [loadCsvData]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(LOVED_TRACKS_STORAGE_KEY, JSON.stringify(lovedTracksById));
    } catch {
      // Ignore storage write failures (e.g., private mode quota limits).
    }
  }, [lovedTracksById]);

  useEffect(() => {
    applyLocalFilters(appliedFilters);
  }, [appliedFilters, applyLocalFilters]);

  const handleFilterChange = (field, value) => {
    const nextValue = Array.isArray(value) ? [...value] : value;
    setDraftFilters((prev) => ({ ...prev, [field]: nextValue }));
  };

  const handleApply = () => {
    setAppliedFilters(cloneFilters(draftFilters));
  };

  const handleReset = () => {
    const resetFilters = buildDefaultFilters(tempoBounds);
    setDraftFilters(resetFilters);
    setAppliedFilters(cloneFilters(resetFilters));
  };

  const handleAlignToCurrentTrack = () => {
    if (!markerTrack) {
      return;
    }

    const nextFilters = cloneFilters(draftFilters);
    nextFilters.genre = markerTrack.track_genre || 'all';
    nextFilters.mode = markerTrack.mode === 0 || markerTrack.mode === 1 ? String(markerTrack.mode) : 'any';

    for (const feature of AUDIO_FEATURE_KEYS) {
      const center = markerTrack[feature];
      if (!Number.isFinite(center)) {
        continue;
      }
      const minValue = clamp(center - FEATURE_WINDOW, 0, 1);
      const maxValue = clamp(center + FEATURE_WINDOW, 0, 1);
      nextFilters[feature] = [
        roundToSecondDecimal(minValue),
        roundToSecondDecimal(maxValue),
      ];
    }

    if (Number.isFinite(markerTrack.tempo)) {
      const delta = markerTrack.tempo * TEMPO_WINDOW_PERCENT;
      nextFilters.tempo = [
        clamp(Math.floor(markerTrack.tempo - delta), tempoBounds.min, tempoBounds.max),
        clamp(Math.ceil(markerTrack.tempo + delta), tempoBounds.min, tempoBounds.max),
      ];
    }

    setDraftFilters(nextFilters);
  };

  const toggleLovedTrack = (track) => {
    setLovedTracksById((prev) => {
      const next = { ...prev };
      if (next[track.track_id]) {
        delete next[track.track_id];
      } else {
        next[track.track_id] = track;
      }
      return next;
    });
  };

  const lovedTracks = useMemo(() => {
    return Object.values(lovedTracksById).sort((a, b) => b.popularity - a.popularity || a.track_id.localeCompare(b.track_id));
  }, [lovedTracksById]);
  const markerTrack = isPlaying ? playerTrack : null;
  const totalPages = Math.max(1, Math.ceil(totalMatching / RESULTS_PAGE_SIZE));
  const pagedTracks = useMemo(() => {
    const start = (currentPage - 1) * RESULTS_PAGE_SIZE;
    return tracks.slice(start, start + RESULTS_PAGE_SIZE);
  }, [currentPage, tracks]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const initSpotifyPlayer = useCallback((IframeApi) => {
    if (!IframeApi || !playerHostRef.current || spotifyControllerRef.current) {
      return;
    }

    IframeApi.createController(
      playerHostRef.current,
      {
        width: '100%',
        height: '80',
        uri: DEFAULT_PLAYER_URI,
      },
      (controller) => {
        spotifyControllerRef.current = controller;
        setPlayerReady(true);
        setPlayerError('');

        controllerCall(controller, 'addListener', 'playback_update', (event) => {
          const payload = event?.data || event;
          const paused =
            payload?.isPaused ??
            payload?.is_paused ??
            payload?.paused ??
            payload?.is_paused_state;

          if (typeof paused === 'boolean') {
            setIsPlaying(!paused);
          }

          const uri = payload?.track?.uri || payload?.item?.uri || payload?.uri;
          if (typeof uri === 'string' && uri.startsWith('spotify:track:')) {
            setActiveTrackId(uri.split(':').pop() || '');
          }
        });
      },
    );
  }, []);

  useEffect(() => {
    let isMounted = true;

    const handleReady = (IframeApi) => {
      if (!isMounted) {
        return;
      }
      setIframeApiLoaded(true);
      initSpotifyPlayer(IframeApi);
    };

    if (window.SpotifyIframeApi) {
      handleReady(window.SpotifyIframeApi);
    } else {
      const previousHandler = window.onSpotifyIframeApiReady;
      window.onSpotifyIframeApiReady = (IframeApi) => {
        window.SpotifyIframeApi = IframeApi;
        handleReady(IframeApi);
        if (typeof previousHandler === 'function') {
          previousHandler(IframeApi);
        }
      };

      const existingScript = document.querySelector('script[data-spotify-iframe-api="1"]');
      if (!existingScript) {
        const script = document.createElement('script');
        script.src = 'https://open.spotify.com/embed/iframe-api/v1';
        script.async = true;
        script.setAttribute('data-spotify-iframe-api', '1');
        document.body.appendChild(script);
      }
    }

    return () => {
      isMounted = false;
      if (spotifyControllerRef.current) {
        controllerCall(spotifyControllerRef.current, 'destroy');
        spotifyControllerRef.current = null;
      }
    };
  }, [initSpotifyPlayer]);

  const handleTogglePlayback = useCallback((track) => {
    const controller = spotifyControllerRef.current;
    if (!controller) {
      setPlayerError('Player is still loading. Please try again in a moment.');
      return;
    }

    setPlayerError('');
    setPlayerTrack(track);

    const isCurrentTrack = activeTrackId === track.track_id;

    try {
      if (isCurrentTrack && isPlaying) {
        controllerCall(controller, 'pause');
        setIsPlaying(false);
        return;
      }

      if (isCurrentTrack && !isPlaying) {
        controllerCall(controller, 'resume');
        controllerCall(controller, 'play');
        setIsPlaying(true);
        return;
      }

      const uri = `spotify:track:${track.track_id}`;
      controllerCall(controller, 'loadUri', uri);
      controllerCall(controller, 'play');
      setActiveTrackId(track.track_id);
      setIsPlaying(true);
    } catch (error) {
      console.error(error);
      setPlayerError('Unable to control Spotify playback for this track.');
    }
  }, [activeTrackId, isPlaying]);

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Container maxWidth="lg" sx={{ py: 2 }}>
        {errorMessage && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errorMessage}
          </Alert>
        )}

        {warningMessage && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {warningMessage}
          </Alert>
        )}

        <Box
          sx={{
            display: 'grid',
            gap: 2,
            alignItems: 'stretch',
            gridTemplateColumns: {
              xs: '1fr',
              lg: '360px minmax(0, 1fr)',
            },
          }}
        >
          <Box sx={{ position: { lg: 'sticky' }, top: { lg: 16 } }}>
            <FilterPanel
              draftFilters={draftFilters}
              genres={genres}
              tempoBounds={tempoBounds}
              loading={loading}
              hasPendingChanges={hasPendingChanges}
              currentTrack={markerTrack}
              onChange={handleFilterChange}
              onApply={handleApply}
              onReset={handleReset}
              onAlignToCurrentTrack={handleAlignToCurrentTrack}
            />
          </Box>

          <Paper
            variant="outlined"
            sx={{
              p: 0,
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              height: { xs: 'auto', lg: 'calc(100vh - 32px)' },
              position: { xs: 'static', lg: 'sticky' },
              top: { lg: 16 },
              overflow: 'hidden',
            }}
          >
            <Box sx={{ p: 1.5, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
              <Typography variant="subtitle2">Now Playing</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                {playerTrack
                  ? `${playerTrack.track_name} - ${formatArtists(playerTrack.artists)}`
                  : 'Choose a track and click play.'}
              </Typography>

              <Box
                ref={playerHostRef}
                sx={{
                  minHeight: 80,
                  '& iframe': {
                    border: 0,
                  },
                }}
              />

              {!playerReady && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  {iframeApiLoaded ? 'Choose a track to start playback.' : 'Loading Spotify player...'}
                </Typography>
              )}

              {playerError && (
                <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                  {playerError}
                </Typography>
              )}
            </Box>

            <Tabs
              value={activeTab}
              onChange={(_, next) => setActiveTab(next)}
              variant="fullWidth"
              sx={{ borderBottom: 1, borderColor: 'divider' }}
            >
              <Tab label="Results" value="results" />
              <Tab label={`Loved Tracks (${lovedTracks.length})`} value="loved" />
            </Tabs>

            <Box sx={{ p: 2, flex: 1, minHeight: 0, overflowY: { xs: 'visible', lg: 'auto' } }}>
              {activeTab === 'results' ? (
                <Box>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                    <Typography variant="h6">Results</Typography>
                    {loadingResults && <CircularProgress size={16} />}
                  </Stack>

                  <Box
                    sx={{
                      mb: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Typography variant="body2" color="text.secondary">
                      Showing {pagedTracks.length} of {totalMatching} matching tracks
                    </Typography>
                    <Pagination
                      count={totalPages}
                      page={currentPage}
                      size="small"
                      color="primary"
                      onChange={(_, page) => setCurrentPage(page)}
                    />
                  </Box>

                  <TrackList
                    title=""
                    tracks={pagedTracks}
                    lovedTrackIds={lovedTracksById}
                    onToggleLove={toggleLovedTrack}
                    onTogglePlayback={handleTogglePlayback}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    emptyMessage="No tracks match the current filters."
                  />

                  <Box
                    sx={{
                      mt: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Typography variant="body2" color="text.secondary">
                      Showing {pagedTracks.length} of {totalMatching} matching tracks
                    </Typography>
                    <Pagination
                      count={totalPages}
                      page={currentPage}
                      size="small"
                      color="primary"
                      onChange={(_, page) => setCurrentPage(page)}
                    />
                  </Box>
                </Box>
              ) : (
                <Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    {lovedTracks.length} loved tracks
                  </Typography>
                  <TrackList
                    title=""
                    tracks={lovedTracks}
                    lovedTrackIds={lovedTracksById}
                    onToggleLove={toggleLovedTrack}
                    onTogglePlayback={handleTogglePlayback}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    emptyMessage="You have not loved any tracks yet."
                  />
                </Box>
              )}
            </Box>
          </Paper>
        </Box>
      </Container>
    </Box>
  );
}

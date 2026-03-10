import {
  Box,
  Button,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Slider,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import FormatAlignCenterRoundedIcon from '@mui/icons-material/FormatAlignCenterRounded';

const AUDIO_FEATURES = [
  { key: 'danceability', label: 'Danceability' },
  { key: 'energy', label: 'Energy' },
  { key: 'speechiness', label: 'Speechiness' },
  { key: 'acousticness', label: 'Acousticness' },
  { key: 'instrumentalness', label: 'Instrumentalness' },
  { key: 'liveness', label: 'Liveness' },
  { key: 'valence', label: 'Valence' },
];

function renderRangeLabel(value, digits = 2) {
  if (!Array.isArray(value) || value.length !== 2) {
    return '-';
  }
  return `${value[0].toFixed(digits)} - ${value[1].toFixed(digits)}`;
}

function FeatureSlider({ label, value, min, max, step, digits, markerValue, onChange }) {
  const marks = Number.isFinite(markerValue)
    ? [{ value: Math.min(max, Math.max(min, markerValue)) }]
    : [];

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
        <Typography variant="body2">{label}</Typography>
        <Typography variant="caption" color="text.secondary">
          {renderRangeLabel(value, digits)}
        </Typography>
      </Stack>
      <Slider
        size="medium"
        value={value}
        min={min}
        max={max}
        step={step}
        marks={marks}
        valueLabelDisplay="auto"
        sx={{
          '& .MuiSlider-rail': {
            height: 2,
          },
          '& .MuiSlider-track': {
            height: 2,
          },
          '& .MuiSlider-thumb': {
            width: 10,
            height: 10,
            zIndex: 2,
          },
          '& .MuiSlider-mark': {
            width: 2,
            height: 16,
            top: '50%',
            transform: 'translate(-1px, -50%)',
            borderRadius: 1,
            bgcolor: 'error.main',
            opacity: 1,
            zIndex: 3,
          },
        }}
        onChange={(_, newValue) => {
          const nextRange = Array.isArray(newValue) ? newValue : [newValue, newValue];
          onChange(nextRange);
        }}
      />
    </Box>
  );
}

function ModeLabel({ text, showMarker }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
      <Box
        component="span"
        sx={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          bgcolor: 'error.main',
          opacity: showMarker ? 1 : 0,
        }}
      />
      {text}
    </Box>
  );
}

export default function FilterPanel({
  draftFilters,
  genres,
  tempoBounds,
  loading,
  hasPendingChanges,
  currentTrack,
  onChange,
  onApply,
  onReset,
  onAlignToCurrentTrack,
}) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="h6" sx={{ mb: 1.5 }}>
        Filters
      </Typography>

      <Stack spacing={2}>
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Genre
          </Typography>
          <FormControl size="small" fullWidth>
            <InputLabel id="genre-label">Genre</InputLabel>
            <Select
              labelId="genre-label"
              label="Genre"
              value={draftFilters.genre}
              onChange={(event) => onChange('genre', event.target.value)}
            >
              <MenuItem value="all">All genres</MenuItem>
              {genres.map((genre) => (
                <MenuItem key={genre} value={genre}>
                  {genre}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <Divider />

        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1.25 }}>
            Musical Characteristics
          </Typography>
          <Stack spacing={1.5}>
            {AUDIO_FEATURES.map((feature) => (
              <FeatureSlider
                key={feature.key}
                label={feature.label}
                value={draftFilters[feature.key]}
                min={0}
                max={1}
                step={0.01}
                digits={2}
                markerValue={currentTrack?.[feature.key]}
                onChange={(newValue) => onChange(feature.key, newValue)}
              />
            ))}
          </Stack>
        </Box>

        <Divider />

        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1.25 }}>
            Mode and Tempo
          </Typography>

          <Box sx={{ mb: 1.5 }}>
            <Typography variant="body2" sx={{ mb: 0.75 }}>
              Mode
            </Typography>
            <ToggleButtonGroup
              size="small"
              value={draftFilters.mode}
              exclusive
              onChange={(_, next) => {
                if (next !== null) {
                  onChange('mode', next);
                }
              }}
            >
              <ToggleButton value="any">Any</ToggleButton>
              <ToggleButton value="0">
                <ModeLabel text="Minor" showMarker={currentTrack?.mode === 0} />
              </ToggleButton>
              <ToggleButton value="1">
                <ModeLabel text="Major" showMarker={currentTrack?.mode === 1} />
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>

          <FeatureSlider
            label="Tempo (BPM)"
            value={draftFilters.tempo}
            min={tempoBounds.min}
            max={tempoBounds.max}
            step={1}
            digits={0}
            markerValue={currentTrack?.tempo}
            onChange={(newValue) => onChange('tempo', newValue)}
          />
        </Box>
      </Stack>

      <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
        <Button variant="contained" onClick={onApply} disabled={loading || !hasPendingChanges}>
          Apply Filters
        </Button>
        <Button variant="outlined" onClick={onReset} disabled={loading}>
          Reset Filters
        </Button>
        <Tooltip title="Align filters to current track">
          <span>
            <Button
              variant="outlined"
              aria-label="Align filters to current track"
              onClick={onAlignToCurrentTrack}
              disabled={loading || !currentTrack}
              sx={{ minWidth: 'auto', px: 1.25 }}
            >
              <FormatAlignCenterRoundedIcon fontSize="small" />
            </Button>
          </span>
        </Tooltip>
      </Stack>
      {hasPendingChanges && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          Changes pending. Click Apply Filters to update results.
        </Typography>
      )}
    </Paper>
  );
}

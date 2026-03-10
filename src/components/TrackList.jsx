import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import StarBorderRoundedIcon from '@mui/icons-material/StarBorderRounded';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import {
  Box,
  IconButton,
  List,
  ListItem,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';

function formatArtists(artists) {
  return (artists || '').split(';').map((part) => part.trim()).filter(Boolean).join(', ');
}

function TrackRow({ track, loved, onToggleLove, onTogglePlayback, isActiveTrackPlaying }) {
  return (
    <ListItem disableGutters>
      <Paper
        variant="outlined"
        sx={{
          width: '100%',
          py: 0.75,
          px: 1,
          borderRadius: 1,
        }}
      >
        <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between">
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
              {track.track_name}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {formatArtists(track.artists)}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
              {track.album_name}
            </Typography>
          </Box>

          <Stack direction="row" spacing={0.25}>
            <Tooltip title={isActiveTrackPlaying ? 'Pause' : 'Play'}>
              <IconButton size="small" onClick={() => onTogglePlayback(track)}>
                {isActiveTrackPlaying ? <PauseRoundedIcon fontSize="small" /> : <PlayArrowRoundedIcon fontSize="small" />}
              </IconButton>
            </Tooltip>

            <Tooltip title={loved ? 'Unlove track' : 'Love track'}>
              <IconButton size="small" onClick={() => onToggleLove(track)} color={loved ? 'warning' : 'default'}>
                {loved ? <StarRoundedIcon fontSize="small" /> : <StarBorderRoundedIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>
      </Paper>
    </ListItem>
  );
}

export default function TrackList({
  title,
  tracks,
  lovedTrackIds,
  onToggleLove,
  onTogglePlayback,
  activeTrackId,
  isPlaying,
  emptyMessage,
}) {
  return (
    <Box>
      {title ? (
        <Typography variant="h6" sx={{ mb: 1 }}>
          {title}
        </Typography>
      ) : null}

      {tracks.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="body2" color="text.secondary">
            {emptyMessage}
          </Typography>
        </Paper>
      ) : (
        <List dense disablePadding>
          {tracks.map((track) => (
            <TrackRow
              key={track.track_id}
              track={track}
              loved={Boolean(lovedTrackIds[track.track_id])}
              onToggleLove={onToggleLove}
              onTogglePlayback={onTogglePlayback}
              isActiveTrackPlaying={isPlaying && activeTrackId === track.track_id}
            />
          ))}
        </List>
      )}
    </Box>
  );
}

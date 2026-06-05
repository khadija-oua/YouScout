import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { getVideo } from '../api/videos';
import { likeVideo, addComment, getComments } from '../api/engagement';
import { colors, spacing } from '../theme';

export default function VideoDetailScreen({ route }) {
  const { videoId } = route.params;
  const [video, setVideo] = useState(null);
  const [comments, setComments] = useState([]);
  const [text, setText] = useState('');

  const loadComments = useCallback(async () => {
    try {
      setComments(await getComments(videoId));
    } catch (e) {
      // ignore
    }
  }, [videoId]);

  useEffect(() => {
    (async () => {
      try {
        setVideo(await getVideo(videoId));
      } catch (e) {
        // ignore
      }
    })();
    loadComments();
  }, [videoId, loadComments]);

  async function onLike() {
    try {
      await likeVideo(videoId);
      Alert.alert('Liked');
    } catch (e) {
      Alert.alert('Error', String(e.message || e));
    }
  }

  async function onComment() {
    if (!text.trim()) return;
    try {
      await addComment(videoId, text.trim());
      setText('');
      loadComments();
    } catch (e) {
      Alert.alert('Error', String(e.message || e));
    }
  }

  return (
    <ScrollView style={styles.container}>
      {video && video.playback_url ? (
        <Video
          source={{ uri: video.playback_url }}
          style={styles.video}
          useNativeControls
          resizeMode={ResizeMode.CONTAIN}
        />
      ) : (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>
            {video ? `Status: ${video.status}` : 'Loading…'}
          </Text>
        </View>
      )}

      <Text style={styles.desc}>{video ? video.description : ''}</Text>

      <View style={styles.row}>
        <TouchableOpacity style={styles.like} onPress={onLike}>
          <Ionicons name="heart" size={18} color={colors.accent} />
          <Text style={styles.likeText}>Like</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.heading}>Comments</Text>
      <View style={styles.commentRow}>
        <TextInput
          style={styles.input}
          placeholder="Add a comment"
          placeholderTextColor={colors.textMuted}
          value={text}
          onChangeText={setText}
        />
        <TouchableOpacity style={styles.send} onPress={onComment}>
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>

      {comments.map((c) => (
        <Text key={c.id} style={styles.comment}>
          {c.text}
        </Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  video: { width: '100%', height: 260, backgroundColor: '#000' },
  placeholder: {
    width: '100%',
    height: 260,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: { color: colors.textMuted },
  desc: { fontSize: 16, padding: spacing.lg, color: colors.text },
  row: { paddingHorizontal: spacing.lg },
  like: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.accentDim,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  likeText: { color: colors.accent, fontWeight: '600' },
  heading: { fontSize: 18, fontWeight: '700', paddingHorizontal: spacing.lg, marginTop: spacing.lg, color: colors.text },
  commentRow: { flexDirection: 'row', padding: spacing.lg },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 10,
    marginRight: 8,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  send: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  sendText: { color: colors.text, fontWeight: '700' },
  comment: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
    fontSize: 15,
    color: colors.text,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});

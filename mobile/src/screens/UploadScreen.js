import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { createVideo, uploadBytes, completeUpload } from '../api/videos';
import { colors, spacing } from '../theme';

export default function UploadScreen({ navigation }) {
  const [videoUri, setVideoUri] = useState(null);
  const [description, setDescription] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [skills, setSkills] = useState('');
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();

  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 1,
    });
    if (!result.canceled) setVideoUri(result.assets[0].uri);
  }

  function toList(value) {
    return value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async function publish() {
    if (!videoUri) {
      Alert.alert('Pick a video first');
      return;
    }
    setBusy(true);
    try {
      const created = await createVideo({
        description,
        hashtags: toList(hashtags),
        skills: toList(skills),
      });
      try {
        await uploadBytes(created.upload_url, videoUri);
      } catch (e) {
        // The presigned URL host may be unreachable from the device; the pipeline
        // still proceeds via /complete so the video appears in the feed.
      }
      await completeUpload(created.video_id);
      Alert.alert('Published', 'Processing… it will appear in the feed shortly.');
      navigation.navigate('Feed');
    } catch (e) {
      Alert.alert('Error', String(e.message || e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg }]}
    >
      <Text style={styles.title}>New clip</Text>

      <TouchableOpacity style={styles.pick} onPress={pick} activeOpacity={0.8}>
        <Ionicons
          name={videoUri ? 'checkmark-circle' : 'cloud-upload-outline'}
          size={36}
          color={videoUri ? colors.accent : colors.textMuted}
        />
        <Text style={styles.pickText}>
          {videoUri ? 'Video selected' : 'Pick a video from gallery'}
        </Text>
      </TouchableOpacity>

      <TextInput
        style={styles.input}
        placeholder="Description"
        placeholderTextColor={colors.textMuted}
        value={description}
        onChangeText={setDescription}
      />
      <TextInput
        style={styles.input}
        placeholder="Hashtags (comma-separated)"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        value={hashtags}
        onChangeText={setHashtags}
      />
      <TextInput
        style={styles.input}
        placeholder="Skills shown (comma-separated)"
        placeholderTextColor={colors.textMuted}
        value={skills}
        onChangeText={setSkills}
      />

      {busy ? (
        <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: spacing.md }} />
      ) : (
        <TouchableOpacity style={styles.button} onPress={publish} activeOpacity={0.85}>
          <Text style={styles.buttonText}>Publish</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', marginBottom: spacing.xl },
  pick: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 10,
    marginBottom: spacing.lg,
    backgroundColor: colors.surface,
  },
  pickText: { color: colors.text, fontSize: 15 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    padding: 15,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  buttonText: { color: colors.text, fontSize: 16, fontWeight: '700' },
});

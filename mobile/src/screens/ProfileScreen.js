import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { getMe, updateProfile } from '../api/identity';
import { getUserVideos } from '../api/videos';
import { useAuth } from '../context/AuthContext';
import { colors, spacing } from '../theme';

export default function ProfileScreen({ navigation }) {
  const { user, signOut } = useAuth();
  const [me, setMe] = useState(null);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [saving, setSaving] = useState(false);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [profile, vids] = await Promise.all([
        getMe().catch(() => null),
        user?.userId ? getUserVideos(user.userId).catch(() => []) : Promise.resolve([]),
      ]);
      if (profile) setMe(profile);
      setVideos(Array.isArray(vids) ? vids : []);
    } finally {
      setLoading(false);
    }
  }, [user?.userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function openEdit() {
    setDraftName(me?.display_name || '');
    setEditing(true);
  }

  async function saveName() {
    const name = draftName.trim();
    if (!name) {
      Alert.alert('Display name cannot be empty');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateProfile({ display_name: name });
      setMe((prev) => ({ ...(prev || {}), ...(updated || { display_name: name }) }));
      setEditing(false);
    } catch (e) {
      Alert.alert('Error', String(e.message || e));
    } finally {
      setSaving(false);
    }
  }

  const displayName = me?.display_name || 'YouScout player';
  const email = me?.email || '';

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + spacing.lg }]}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>
          {displayName.slice(0, 1).toUpperCase()}
        </Text>
      </View>
      <Text style={styles.name}>{displayName}</Text>
      {email ? <Text style={styles.email}>{email}</Text> : null}

      <View style={styles.actions}>
        <TouchableOpacity style={styles.editBtn} onPress={openEdit}>
          <Ionicons name="create-outline" size={18} color={colors.text} />
          <Text style={styles.editText}>Edit profile</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.logoutBtn} onPress={signOut}>
          <Ionicons name="log-out-outline" size={18} color={colors.accent} />
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>My clips ({videos.length})</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={videos}
        keyExtractor={(it) => it.video_id || it.id}
        numColumns={3}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={load}
            tintColor={colors.text}
            colors={[colors.accent]}
          />
        }
        ListEmptyComponent={
          !loading ? (
            <Text style={styles.emptyText}>No clips published yet.</Text>
          ) : null
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.tile}
            activeOpacity={0.8}
            onPress={() =>
              navigation.navigate('VideoDetail', { videoId: item.video_id || item.id })
            }
          >
            <Ionicons name="play" size={20} color={colors.textMuted} style={styles.tilePlay} />
            <Text style={styles.tileDesc} numberOfLines={3}>
              {item.description || '(no description)'}
            </Text>
          </TouchableOpacity>
        )}
      />

      <Modal visible={editing} transparent animationType="fade" onRequestClose={() => setEditing(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit display name</Text>
            <TextInput
              style={styles.input}
              value={draftName}
              onChangeText={setDraftName}
              placeholder="Display name"
              placeholderTextColor={colors.textMuted}
              autoFocus
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={() => setEditing(false)}
                disabled={saving}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.saveBtn]}
                onPress={saveName}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={colors.text} />
                ) : (
                  <Text style={styles.saveText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.accent,
  },
  avatarText: { color: colors.text, fontSize: 36, fontWeight: '700' },
  name: { color: colors.text, fontSize: 20, fontWeight: '700', marginTop: 12 },
  email: { color: colors.textMuted, fontSize: 14, marginTop: 4 },
  actions: { flexDirection: 'row', marginTop: 18, gap: 12 },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: colors.surfaceAlt,
  },
  editText: { color: colors.text, fontWeight: '600' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  logoutText: { color: colors.accent, fontWeight: '600' },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
    alignSelf: 'flex-start',
    marginTop: 26,
  },
  tile: {
    flex: 1 / 3,
    aspectRatio: 0.7,
    margin: 1,
    backgroundColor: colors.surface,
    padding: 8,
    justifyContent: 'flex-end',
  },
  tilePlay: { position: 'absolute', top: 8, right: 8 },
  tileDesc: { color: colors.textMuted, fontSize: 12 },
  emptyText: { color: colors.textMuted, textAlign: 'center', marginTop: 24, fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 16 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.bg,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  modalBtn: { paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8, minWidth: 88, alignItems: 'center' },
  cancelBtn: { backgroundColor: colors.surfaceAlt },
  cancelText: { color: colors.text, fontWeight: '600' },
  saveBtn: { backgroundColor: colors.accent },
  saveText: { color: colors.text, fontWeight: '700' },
});

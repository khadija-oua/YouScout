import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TouchableWithoutFeedback,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Dimensions,
  Share,
  Alert,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { getFeed, likeVideo } from '../api/engagement';
import { getVideo } from '../api/videos';
import { colors } from '../theme';

const WINDOW_H = Dimensions.get('window').height;

// A single full-screen feed item: autoplays its video when in focus,
// lazily fetches its playback URL, and overlays the action rail + caption.
function FeedItem({ item, isActive, height, navigation }) {
  const videoRef = useRef(null);
  const [details, setDetails] = useState(null); // { playback_url, status } | null
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false); // manual tap-to-pause
  const [liked, setLiked] = useState(false);

  // Enrich the lean feed item with its playback URL / status.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await getVideo(item.video_id);
        if (alive) setDetails(data);
      } catch (e) {
        // leave details null -> placeholder
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [item.video_id]);

  // Pause/reset when this item scrolls out of focus.
  useEffect(() => {
    if (!isActive) {
      setPaused(false);
      videoRef.current?.pauseAsync?.().catch(() => {});
    }
  }, [isActive]);

  const onLike = useCallback(async () => {
    setLiked((v) => !v); // optimistic
    try {
      await likeVideo(item.video_id);
    } catch (e) {
      setLiked((v) => !v); // revert on failure
    }
  }, [item.video_id]);

  const onShare = useCallback(() => {
    Share.share({
      message: `Check out this YouScout clip: ${item.description || item.video_id}`,
    }).catch(() => {});
  }, [item.description, item.video_id]);

  const onRate = useCallback(() => {
    Alert.alert('Rate skills', 'Scout rating for this player is coming soon ⭐');
  }, []);

  const published = details && details.status === 'published' && details.playback_url;
  const ownerTag = `@${String(item.owner_id || '').slice(0, 8)}`;

  return (
    <View style={[styles.item, { height }]}>
      <TouchableWithoutFeedback onPress={() => setPaused((p) => !p)}>
        <View style={styles.fill}>
          {published ? (
            <Video
              ref={videoRef}
              source={{ uri: details.playback_url }}
              style={styles.fill}
              resizeMode={ResizeMode.COVER}
              isLooping
              shouldPlay={isActive && !paused}
            />
          ) : (
            <View style={[styles.fill, styles.placeholder]}>
              {loading ? (
                <ActivityIndicator color={colors.accent} size="large" />
              ) : (
                <>
                  <Ionicons name="film-outline" size={48} color={colors.textMuted} />
                  <Text style={styles.placeholderText}>
                    {details ? `Status: ${details.status}` : 'Unavailable'}
                  </Text>
                </>
              )}
            </View>
          )}

          {/* Pause indicator */}
          {published && paused && isActive ? (
            <View style={styles.pauseBadge}>
              <Ionicons name="play" size={64} color="rgba(255,255,255,0.85)" />
            </View>
          ) : null}
        </View>
      </TouchableWithoutFeedback>

      {/* Right-side vertical action rail */}
      <View style={styles.rail}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {String(item.owner_id || '?').slice(0, 1).toUpperCase()}
          </Text>
        </View>

        <TouchableOpacity style={styles.railBtn} onPress={onLike}>
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={34}
            color={liked ? colors.like : colors.text}
          />
          <Text style={styles.railLabel}>Like</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.railBtn}
          onPress={() => navigation.navigate('VideoDetail', { videoId: item.video_id })}
        >
          <Ionicons name="chatbubble-ellipses" size={32} color={colors.text} />
          <Text style={styles.railLabel}>Comment</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.railBtn} onPress={onRate}>
          <Ionicons name="star" size={32} color={colors.star} />
          <Text style={styles.railLabel}>Rate</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.railBtn} onPress={onShare}>
          <Ionicons name="arrow-redo" size={32} color={colors.text} />
          <Text style={styles.railLabel}>Share</Text>
        </TouchableOpacity>
      </View>

      {/* Bottom-left caption over a subtle gradient */}
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.7)']}
        style={styles.captionGradient}
        pointerEvents="none"
      >
        <Text style={styles.owner}>{ownerTag}</Text>
        {item.description ? <Text style={styles.desc}>{item.description}</Text> : null}
      </LinearGradient>
    </View>
  );
}

const VIEWABILITY = { itemVisiblePercentThreshold: 80 };

export default function FeedScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [containerH, setContainerH] = useState(WINDOW_H);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const feed = await getFeed();
      setItems(feed);
      if (feed.length) setActiveId((cur) => cur ?? feed[0].video_id);
    } catch (e) {
      // keep whatever we already have
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setActiveId(viewableItems[0].item.video_id);
    }
  }).current;

  const viewabilityConfigCallbackPairs = useRef([
    { viewabilityConfig: VIEWABILITY, onViewableItemsChanged },
  ]).current;

  return (
    <View
      style={styles.container}
      onLayout={(e) => setContainerH(e.nativeEvent.layout.height)}
    >
      <FlatList
        data={items}
        keyExtractor={(it) => it.video_id}
        pagingEnabled
        snapToInterval={containerH}
        snapToAlignment="start"
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, index) => ({
          length: containerH,
          offset: containerH * index,
          index,
        })}
        viewabilityConfigCallbackPairs={viewabilityConfigCallbackPairs}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={load}
            tintColor={colors.text}
            colors={[colors.accent]}
          />
        }
        contentContainerStyle={items.length ? null : styles.emptyWrap}
        ListEmptyComponent={
          !refreshing ? (
            <View style={styles.empty}>
              <Ionicons name="football-outline" size={56} color={colors.textMuted} />
              <Text style={styles.emptyText}>No clips yet.</Text>
              <Text style={styles.emptySub}>Pull to refresh after publishing.</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <FeedItem
            item={item}
            isActive={item.video_id === activeId}
            height={containerH}
            navigation={navigation}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  fill: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.bg },
  item: { width: '100%', backgroundColor: colors.bg },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderText: { color: colors.textMuted, marginTop: 12, fontSize: 14 },
  pauseBadge: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rail: {
    position: 'absolute',
    right: 10,
    bottom: 110,
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 2,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  avatarText: { color: colors.text, fontSize: 20, fontWeight: '700' },
  railBtn: { alignItems: 'center', marginBottom: 20 },
  railLabel: { color: colors.text, fontSize: 11, marginTop: 4, fontWeight: '500' },
  captionGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 40,
    paddingBottom: 28,
  },
  owner: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 6 },
  desc: { color: colors.text, fontSize: 14, lineHeight: 19, paddingRight: 72 },
  emptyWrap: { flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { color: colors.text, fontSize: 17, fontWeight: '600', marginTop: 16 },
  emptySub: { color: colors.textMuted, fontSize: 14, marginTop: 6 },
});

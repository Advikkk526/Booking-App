import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Booking, ChatMessage, Listing, UserProfile } from '../packages/shared/types';
import { mobileApi, setMobileAuthToken } from './src/api';
import { theme } from './src/theme';

type Tab = 'explore' | 'bookings' | 'messages' | 'profile';

export default function App() {
  const [tab, setTab] = useState<Tab>('explore');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [email, setEmail] = useState('maya.patel@cova.example');
  const [password, setPassword] = useState('CovaDemo!2026');
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    mobileApi.listings
      .list()
      .then((res) => setListings(res.listings))
      .catch(() => setStatus('Start the shared backend at EXPO_PUBLIC_API_URL to load live listings.'));
  }, []);

  useEffect(() => {
    if (!user) return;
    mobileApi.bookings
      .list()
      .then((res) => {
        setBookings(res.bookings);
        if (!selectedBookingId && res.bookings[0]) setSelectedBookingId(res.bookings[0].id);
      })
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    if (!user || !selectedBookingId) return;
    mobileApi.messages
      .list(selectedBookingId)
      .then((res) => setMessages(res.messages))
      .catch(() => undefined);
  }, [user, selectedBookingId]);

  const signIn = async () => {
    try {
      const res = await mobileApi.auth.login({ email, password });
      setMobileAuthToken(res.token);
      setUser(res.user);
      setStatus(null);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Sign in failed.');
    }
  };

  const signOut = async () => {
    await mobileApi.auth.logout().catch(() => undefined);
    setMobileAuthToken(null);
    setUser(null);
    setBookings([]);
    setMessages([]);
  };

  const bookQuickSlot = async (listing: Listing) => {
    if (!user) {
      setTab('profile');
      setStatus('Sign in to reserve a slot.');
      return;
    }
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const slot = listing.availableSlots[0] || '09:00';
    try {
      const res = await mobileApi.bookings.create({
        listingId: listing.id,
        date: tomorrow,
        timeSlot: slot,
        guests: 1,
        paymentProvider: 'stripe_sandbox',
      });
      setBookings((prev) => [res.booking, ...prev]);
      setSelectedBookingId(res.booking.id);
      setStatus(`Held ${res.booking.referenceCode} for ${tomorrow} at ${slot}.`);
      setTab('bookings');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not hold slot.');
    }
  };

  const sendMessage = async () => {
    if (!selectedBookingId || !draft.trim()) return;
    try {
      const res = await mobileApi.messages.send(selectedBookingId, draft.trim());
      setMessages((prev) => [...prev, res.message]);
      setDraft('');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to send message.');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Text style={styles.brand}>Cova</Text>
        <Text style={styles.headerMeta}>{user ? user.name.split(' ')[0] : 'Guest'}</Text>
      </View>

      {status ? (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{status}</Text>
        </View>
      ) : null}

      <View style={styles.content}>
        {tab === 'explore' && (
          <FlatList
            data={listings}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Text style={styles.meta}>
                  {item.category} · {item.location} · {item.rating.toFixed(1)}
                </Text>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardSubtitle}>{item.subtitle}</Text>
                <View style={styles.cardFooter}>
                  <Text style={styles.price}>${(item.priceCents / 100).toFixed(0)}</Text>
                  <Pressable style={styles.primaryBtn} onPress={() => bookQuickSlot(item)}>
                    <Text style={styles.primaryBtnText}>Hold next slot</Text>
                  </Pressable>
                </View>
              </View>
            )}
          />
        )}

        {tab === 'bookings' && (
          <FlatList
            data={bookings}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
            ListEmptyComponent={<Text style={styles.emptyText}>Sign in and reserve a space to see bookings.</Text>}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Text style={styles.meta}>
                  {item.referenceCode} · {item.status} · {item.paymentStatus}
                </Text>
                <Text style={styles.cardTitle}>{item.listingTitle}</Text>
                <Text style={styles.cardSubtitle}>
                  {item.date} at {item.timeSlot} · ${(item.totalCents / 100).toFixed(2)}
                </Text>
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => {
                    setSelectedBookingId(item.id);
                    setTab('messages');
                  }}
                >
                  <Text style={styles.secondaryBtnText}>Open chat</Text>
                </Pressable>
              </View>
            )}
          />
        )}

        {tab === 'messages' && (
          <View style={styles.chatContainer}>
            <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}>
              {messages.map((m) => {
                const mine = user?.id === m.senderId;
                return (
                  <View key={m.id} style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
                    <Text style={mine ? styles.bubbleTextMine : styles.bubbleTextOther}>{m.body}</Text>
                  </View>
                );
              })}
            </ScrollView>
            <View style={styles.composer}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Write a message..."
                style={styles.input}
              />
              <Pressable style={styles.primaryBtn} onPress={sendMessage}>
                <Text style={styles.primaryBtnText}>Send</Text>
              </Pressable>
            </View>
          </View>
        )}

        {tab === 'profile' && (
          <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
            {user ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{user.name}</Text>
                <Text style={styles.cardSubtitle}>
                  {user.email} · {user.role}
                </Text>
                <Pressable style={styles.secondaryBtn} onPress={signOut}>
                  <Text style={styles.secondaryBtnText}>Sign out</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Sign in to Cova</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  placeholder="Email"
                  style={styles.input}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="Password"
                  style={styles.input}
                />
                <Pressable style={styles.primaryBtn} onPress={signIn}>
                  <Text style={styles.primaryBtnText}>Sign in</Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
        )}
      </View>

      <View style={styles.tabBar}>
        {(['explore', 'bookings', 'messages', 'profile'] as Tab[]).map((t) => (
          <Pressable key={t} style={styles.tabBtn} onPress={() => setTab(t)}>
            <Text style={[styles.tabLabel, tab === t && styles.tabLabelActive]}>
              {t[0].toUpperCase() + t.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  header: {
    height: 56,
    paddingHorizontal: theme.spacing.lg,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { fontSize: 20, fontWeight: '700', color: theme.colors.textPrimary },
  headerMeta: { fontSize: 13, color: theme.colors.textMuted },
  banner: { backgroundColor: theme.colors.accentSoft, padding: theme.spacing.md },
  bannerText: { fontSize: 12, color: theme.colors.accentText },
  content: { flex: 1 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  meta: { fontSize: 12, color: theme.colors.textMuted },
  cardTitle: { fontSize: 17, fontWeight: '600', color: theme.colors.textPrimary },
  cardSubtitle: { fontSize: 13, color: theme.colors.textSecondary },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  price: { fontSize: 16, fontWeight: '600', color: theme.colors.textPrimary },
  primaryBtn: {
    backgroundColor: theme.colors.accent,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 10,
    borderRadius: theme.radii.md,
    alignItems: 'center',
  },
  primaryBtnText: { color: theme.colors.textInverse, fontSize: 13, fontWeight: '600' },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 10,
    borderRadius: theme.radii.md,
    alignItems: 'center',
  },
  secondaryBtnText: { color: theme.colors.textPrimary, fontSize: 13, fontWeight: '500' },
  emptyText: { fontSize: 13, color: theme.colors.textMuted, textAlign: 'center', marginTop: 40 },
  chatContainer: { flex: 1 },
  bubble: { padding: 12, borderRadius: 16, maxWidth: '80%' },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: theme.colors.accent },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: theme.colors.surfaceMuted },
  bubbleTextMine: { color: theme.colors.textInverse, fontSize: 14 },
  bubbleTextOther: { color: theme.colors.textPrimary, fontSize: 14 },
  composer: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  input: {
    flex: 1,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    color: theme.colors.textPrimary,
  },
  tabBar: {
    height: 60,
    flexDirection: 'row',
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 11, color: theme.colors.textMuted, fontWeight: '500' },
  tabLabelActive: { color: theme.colors.accent, fontWeight: '600' },
});

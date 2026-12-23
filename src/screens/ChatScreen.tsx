import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, TextInput,
  TouchableOpacity, KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../stores/authStore';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';

interface Message {
  message_id: string; service_id: string; sender_id: string;
  sender_name: string; content: string; message_type: string; created_at: string;
}

export default function ChatScreen() {
  const router  = useRouter();
  const params  = useLocalSearchParams();
  const { colors } = useTheme();
  const styles  = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuthStore();

  const serviceId   = params.serviceId  as string;
  const serviceType = (params.serviceType as string) || '';
  const providerId  = (params.providerId as string) || undefined;

  const [messages, setMessages]             = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [lastMessageAt, setLastMessageAt]   = useState<string | null>(null);
  const [newMessage, setNewMessage]         = useState('');
  const [loading, setLoading]               = useState(false);
  const [errorMessage, setErrorMessage]     = useState<string | null>(null);
  const flatListRef = useRef<FlatList>(null);
  const lastMessageAtRef = useRef<string | null>(null);

  const mergeUniqueMessages = useCallback((prev: Message[], incoming: Message[]): Message[] => {
    if (!incoming.length) return prev;
    const seen = new Set(prev.map((m) => String(m.message_id)));
    const next = [...prev];
    for (const msg of incoming) {
      if (!msg?.message_id) continue;
      const key = String(msg.message_id);
      if (!seen.has(key)) {
        seen.add(key);
        next.push(msg);
      }
    }
    return next;
  }, []);

  const updateLastMessageAt = useCallback((timestamp?: string | null) => {
    if (!timestamp) return;
    if (!lastMessageAtRef.current || timestamp > lastMessageAtRef.current) {
      lastMessageAtRef.current = timestamp;
      setLastMessageAt(timestamp);
    }
  }, []);

  const createServiceConversation = useCallback(async () => {
    if (!serviceId || !serviceType || !providerId) throw new Error('Faltan parámetros para crear conversación');
    const response = await api.post(API_ROUTES.chat.createServiceConversation, {
      service_type: serviceType, service_id: serviceId, other_user_id: providerId,
    });
    return response.data.conversation_id || response.data.conversation?.conversation_id;
  }, [providerId, serviceId, serviceType]);

  const fetchMessages = useCallback(async () => {
    if (!serviceId || !serviceType) {
      setErrorMessage('Parámetros de chat inválidos. Revisa el servicio y vuelve a intentarlo.'); return;
    }
    try {
      setErrorMessage(null);
      const response = await api.get(API_ROUTES.chat.serviceConversation(serviceType, serviceId));
      const convId: string    = response.data.conversation_id;
      const fetched: Message[] = response.data.messages || [];
      setConversationId(convId);
      setMessages(mergeUniqueMessages([], fetched));
      if (fetched.length > 0) updateLastMessageAt(fetched[fetched.length - 1].created_at);
      api.post(API_ROUTES.chat.markConversationRead(convId)).catch(() => {});
    } catch (error: any) {
      if (error.response?.status === 404 && providerId) {
        try {
          const createdId = await createServiceConversation();
          if (createdId) {
            setConversationId(createdId);
            const r = await api.get(API_ROUTES.chat.serviceConversation(serviceType, serviceId));
            const fetched: Message[] = r.data.messages || [];
            setMessages(mergeUniqueMessages([], fetched));
            if (fetched.length > 0) updateLastMessageAt(fetched[fetched.length - 1].created_at);
            return;
          }
        } catch { /* fall through */ }
      }
      setErrorMessage(providerId ? 'No se pudo cargar el chat. Intenta de nuevo más tarde.' : 'Aún no hay proveedor asignado para este servicio.');
    }
  }, [createServiceConversation, mergeUniqueMessages, providerId, serviceId, serviceType, updateLastMessageAt]);

  const pollNewMessages = useCallback(async () => {
    if (!conversationId) return;
    try {
      const since = lastMessageAtRef.current || lastMessageAt;
      const p = since ? { since } : {};
      const response = await api.get(API_ROUTES.chat.conversationMessages(conversationId), { params: p });
      const newMsgs: Message[] = response.data.messages || [];
      if (newMsgs.length > 0) {
        setMessages((prev) => mergeUniqueMessages(prev, newMsgs));
        updateLastMessageAt(newMsgs[newMsgs.length - 1].created_at);
        api.post(API_ROUTES.chat.markConversationRead(conversationId)).catch(() => {});
      }
    } catch { /* silencioso */ }
  }, [conversationId, lastMessageAt, mergeUniqueMessages, updateLastMessageAt]);

  const sendMessage = async () => {
    const content = newMessage.trim();
    if (!content || loading) return;
    if (!conversationId) { setErrorMessage('Conversación no disponible.'); return; }
    setLoading(true);
    try {
      const response = await api.post(API_ROUTES.chat.conversationMessages(conversationId), { content });
      const sentMsg: Message = response.data.message || response.data;
      if (sentMsg?.created_at) {
        updateLastMessageAt(sentMsg.created_at);
      }
      setMessages((prev) => mergeUniqueMessages(prev, [sentMsg]));
      setNewMessage('');
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    } catch {
      Alert.alert('Error', 'No se pudo enviar el mensaje');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchMessages(); }, [fetchMessages]);
  useEffect(() => {
    if (!conversationId) return;
    const interval = setInterval(pollNewMessages, 5000);
    return () => clearInterval(interval);
  }, [conversationId, pollNewMessages]);
  useEffect(() => {
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
  }, [messages]);

  const renderMessage = ({ item }: { item: Message }) => {
    const isOwn = item.sender_id === user?.user_id;
    return (
      <View style={[styles.messageContainer, isOwn ? styles.ownMessage : styles.otherMessage]}>
        {!isOwn && <Text style={styles.senderName}>{item.sender_name}</Text>}
        <View style={[styles.messageBubble, isOwn ? styles.ownBubble : styles.otherBubble]}>
          <Text style={[styles.messageText, isOwn ? styles.ownText : styles.otherText]}>{item.content}</Text>
        </View>
        <Text style={[styles.messageTime, isOwn ? styles.ownTime : styles.otherTime]}>
          {new Date(item.created_at).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Chat del Servicio</Text>
          <TouchableOpacity onPress={fetchMessages} style={styles.refreshButton}>
            <Ionicons name="refresh" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {errorMessage && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{errorMessage}</Text>
          </View>
        )}

        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.message_id}
          renderItem={renderMessage}
          contentContainerStyle={styles.messagesContainer}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="chatbubble-outline" size={64} color={colors.textLight} />
              <Text style={styles.emptyText}>No hay mensajes aún</Text>
              <Text style={styles.emptySubtext}>Envía el primer mensaje</Text>
            </View>
          }
        />

        <View style={styles.inputContainer}>
          <TextInput
            style={styles.textInput}
            placeholder="Escribe un mensaje..."
            placeholderTextColor={colors.textLight}
            value={newMessage}
            onChangeText={setNewMessage}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!newMessage.trim() || loading) && styles.sendButtonDisabled]}
            onPress={sendMessage}
            disabled={!newMessage.trim() || loading}
          >
            <Ionicons name="send" size={20} color={(!newMessage.trim() || loading) ? colors.textLight : colors.primary} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:          { flex: 1, backgroundColor: colors.background },
    header:             { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
    backButton:         { padding: SPACING.sm },
    title:              { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text },
    refreshButton:      { padding: SPACING.sm },
    errorBanner:        { marginHorizontal: SPACING.md, marginTop: SPACING.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: BORDER_RADIUS.md, backgroundColor: colors.accent + '20', borderWidth: 1, borderColor: colors.accent + '40' },
    errorBannerText:    { fontSize: FONT_SIZE.sm, color: colors.accent, fontWeight: '500' },
    messagesContainer:  { padding: SPACING.md, paddingBottom: SPACING.xl, backgroundColor: colors.background },
    messageContainer:   { marginBottom: SPACING.md, maxWidth: '80%' },
    ownMessage:         { alignSelf: 'flex-end', alignItems: 'flex-end' },
    otherMessage:       { alignSelf: 'flex-start', alignItems: 'flex-start' },
    senderName:         { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.xs },
    messageBubble:      { borderRadius: BORDER_RADIUS.lg, padding: SPACING.sm, maxWidth: '100%' },
    ownBubble:          { backgroundColor: colors.primary },
    otherBubble:        { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    messageText:        { fontSize: FONT_SIZE.md },
    ownText:            { color: colors.textOnPrimary },
    otherText:          { color: colors.text },
    messageTime:        { fontSize: FONT_SIZE.xs, marginTop: SPACING.xs },
    ownTime:            { color: colors.textSecondary },
    otherTime:          { color: colors.textLight },
    emptyContainer:     { alignItems: 'center', justifyContent: 'center', paddingVertical: SPACING.xxl * 2, backgroundColor: colors.background },
    emptyText:          { fontSize: FONT_SIZE.lg, color: colors.textSecondary, marginTop: SPACING.md },
    emptySubtext:       { fontSize: FONT_SIZE.sm, color: colors.textLight, marginTop: SPACING.xs },
    inputContainer:     { flexDirection: 'row', alignItems: 'flex-end', padding: SPACING.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
    textInput:          { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, padding: SPACING.sm, marginRight: SPACING.sm, maxHeight: 100, backgroundColor: colors.surfaceHighlight, fontSize: FONT_SIZE.md, color: colors.text },
    sendButton:         { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center' },
    sendButtonDisabled: { backgroundColor: colors.surfaceHighlight },
  });
}

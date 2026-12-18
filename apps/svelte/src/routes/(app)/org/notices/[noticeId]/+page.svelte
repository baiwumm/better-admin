<script lang="ts">
	import { page } from '$app/state';
	import NoticeDetailPage from '#lib/features/notice/notice-detail-page.svelte';
</script>

<NoticeDetailPage noticeId={page.params.noticeId ?? ''} />

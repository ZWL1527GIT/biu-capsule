import { expect, it, vi } from 'vitest';
vi.mock('@/service/web-player',()=>({getWebPlayerInfo:vi.fn()}));
vi.mock('@/service/ai-lyrics',()=>({getLyric:vi.fn()}));
import {getWebPlayerInfo} from '@/service/web-player';
import {getLyricsByBili} from '../src/components/lyrics/get-lyrics';
it('distinguishes failed subtitle requests from successful empty subtitles',async()=>{
vi.mocked(getWebPlayerInfo).mockResolvedValue({code:-101,message:'login',ttl:1});
await expect(getLyricsByBili({cid:123})).rejects.toThrow();
vi.mocked(getWebPlayerInfo).mockResolvedValue({code:0,message:'ok',ttl:1});
await expect(getLyricsByBili({cid:123})).resolves.toBeNull();
});

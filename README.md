# 대결 애니메이션 (흑수 사 필두 vs 취검객)

두 캐릭터가 폐허 거리에서 싸우는 약 45초짜리 영상(2560×1440, 60fps)을 만드는 코드입니다.
참격, 불꽃, 뱀, 연기, 수묵 같은 이펙트는 모두 WebGL2 셰이더로 직접 그리고, 효과음과 음악도 모두 코드로 합성합니다.

> 원작 게임의 캐릭터 그림, 배경, 음성은 저장소에 들어 있지 않습니다. 직접 준비해야 합니다.

## 필요한 도구
- Node.js, Playwright(Chromium), ffmpeg
- Python 3, numpy, opencv-python, scipy, torch(그림 복원용)
- [Real-ESRGAN anime 6B 가중치](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.2.4)(`RealESRGAN_x4plus_anime_6B.pth`)

## 만드는 순서
```bash
# 1. 저해상도 프레임을 4배로 복원하고 스프라이트로 정리 → fight/assets/spr
python3 fight/upscale.py <가중치.pth> <추출한 프레임 폴더> <복원 폴더> <프레임 이름...>
python3 fight/prepare.py <추출한 프레임 폴더> <복원 폴더>
# 2. 소리 합성 (대사 폴더: d1~d9.wav, m1~m4.wav)
mkdir -p fight/out
python3 fight/audio.py <대사 폴더> fight/out/audio.wav
# 3. 전체 렌더링 → fight/out/fight.mp4
fight/render.sh
# 특정 시각만 그림으로 확인
node fight/render.mjs still fight/out/still 20.15 61.3
```

## 구성
| 파일 | 역할 |
|---|---|
| `fight/src/engine.js` | HDR 렌더러, 셰이더, 후처리(블룸, 색수차, 왜곡, 바닥 반사) |
| `fight/src/vfx.js` | 참격, 타격, 회오리, 뱀, 먹 등 이펙트 부품 |
| `fight/src/show.js` | 동작, 카메라, 이펙트 연출 |
| `fight/src/timeline.js` | 구간별 재생 속도, 타격 정지, 대사와 자막 시각 |
| `fight/render.mjs`, `fight/render.sh` | 프레임 출력과 인코딩 |
| `fight/audio.py` | 효과음과 음악 합성, 대사 배치 |
| `fight/upscale.py`, `fight/prepare.py` | 그림 복원과 정리 |

모든 프레임은 시각만으로 정해지므로 몇 번을 그려도 결과가 같습니다.

## 글꼴
- Ma Shan Zheng, 나눔명조 ExtraBold (둘 다 SIL Open Font License)

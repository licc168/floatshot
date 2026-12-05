#import <AVFoundation/AVFoundation.h>
#import <AudioToolbox/AudioToolbox.h>
#import <CoreAudio/CoreAudio.h>
#import <CoreMedia/CoreMedia.h>
#import <Foundation/Foundation.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>

#include <math.h>
#include <stdatomic.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static char *shotlet_dup_utf8(NSString *text) {
    if (text == nil) {
        text = @"";
    }
    const char *utf8 = text.UTF8String;
    if (utf8 == NULL) {
        utf8 = "";
    }
    size_t length = strlen(utf8);
    char *copy = malloc(length + 1);
    if (copy == NULL) {
        return NULL;
    }
    memcpy(copy, utf8, length + 1);
    return copy;
}

static void shotlet_set_error(char **error_out, NSString *message) {
    if (error_out == NULL) {
        return;
    }
    *error_out = shotlet_dup_utf8(message.length > 0 ? message : @"录制声音失败");
}

static void shotlet_write_le16(uint8_t *dst, uint16_t value) {
    dst[0] = (uint8_t)(value & 0xFF);
    dst[1] = (uint8_t)((value >> 8) & 0xFF);
}

static void shotlet_write_le32(uint8_t *dst, uint32_t value) {
    dst[0] = (uint8_t)(value & 0xFF);
    dst[1] = (uint8_t)((value >> 8) & 0xFF);
    dst[2] = (uint8_t)((value >> 16) & 0xFF);
    dst[3] = (uint8_t)((value >> 24) & 0xFF);
}

static void shotlet_write_wav_header(FILE *fp, uint16_t channels, uint32_t rate, uint16_t bits, uint16_t tag, uint32_t data_len) {
    uint16_t block = (uint16_t)(channels * (bits / 8));
    uint32_t average = rate * (uint32_t)block;
    uint8_t header[44];
    memcpy(header, "RIFF", 4);
    shotlet_write_le32(header + 4, 36 + data_len);
    memcpy(header + 8, "WAVEfmt ", 8);
    shotlet_write_le32(header + 16, 16);
    shotlet_write_le16(header + 20, tag);
    shotlet_write_le16(header + 22, channels);
    shotlet_write_le32(header + 24, rate);
    shotlet_write_le32(header + 28, average);
    shotlet_write_le16(header + 32, block);
    shotlet_write_le16(header + 34, bits);
    memcpy(header + 36, "data", 4);
    shotlet_write_le32(header + 40, data_len);
    fwrite(header, 1, sizeof(header), fp);
}

static int16_t shotlet_float_to_s16(float sample) {
    if (!isfinite(sample)) {
        return 0;
    }
    if (sample > 1.0f) {
        sample = 1.0f;
    } else if (sample < -1.0f) {
        sample = -1.0f;
    }
    long rounded = lrintf(sample * 32767.0f);
    if (rounded > 32767) {
        return 32767;
    }
    if (rounded < -32768) {
        return -32768;
    }
    return (int16_t)rounded;
}

static BOOL shotlet_is_macos_13_or_newer(void) {
    NSOperatingSystemVersion minVer = {13, 0, 0};
    return [[NSProcessInfo processInfo] isOperatingSystemAtLeastVersion:minVer];
}

@interface ShotletAudioRecorder : NSObject <AVCaptureAudioDataOutputSampleBufferDelegate> {
@public
    FILE *_fp;
    dispatch_queue_t _writeQueue;
    atomic_int _paused;
    atomic_int _stopped;
    uint64_t _dataLen;
    NSString *_wavPath;
    AVCaptureSession *_micSession;
    id _speakerStream;
    id _speakerOutput;
}
- (BOOL)openWav:(NSString *)path error:(NSString **)errorOut;
- (void)writeSampleBuffer:(CMSampleBufferRef)sampleBuffer;
- (BOOL)finishAndReturnError:(NSString **)errorOut;
@end

#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wunguarded-availability-new"
API_AVAILABLE(macos(13.0))
@interface ShotletSpeakerOutput : NSObject <SCStreamOutput, SCStreamDelegate>
@property (nonatomic, weak) ShotletAudioRecorder *recorder;
@end

@implementation ShotletSpeakerOutput
- (void)stream:(SCStream *)stream didOutputSampleBuffer:(CMSampleBufferRef)sampleBuffer ofType:(SCStreamOutputType)type {
    (void)stream;
    if (type != SCStreamOutputTypeAudio) {
        return;
    }
    [self.recorder writeSampleBuffer:sampleBuffer];
}

- (void)stream:(SCStream *)stream didStopWithError:(NSError *)error {
    (void)stream;
    (void)error;
}
@end
#pragma clang diagnostic pop

@implementation ShotletAudioRecorder

- (instancetype)init {
    self = [super init];
    if (self != nil) {
        _writeQueue = dispatch_queue_create("com.shotlet.audio.write", DISPATCH_QUEUE_SERIAL);
        atomic_init(&_paused, 0);
        atomic_init(&_stopped, 0);
    }
    return self;
}

- (void)dealloc {
    if (_fp != NULL) {
        fclose(_fp);
        _fp = NULL;
    }
}

- (BOOL)openWav:(NSString *)path error:(NSString **)errorOut {
    _wavPath = [path copy];
    const char *cpath = path.fileSystemRepresentation;
    if (cpath == NULL) {
        if (errorOut != NULL) {
            *errorOut = @"音频文件路径无效";
        }
        return NO;
    }
    _fp = fopen(cpath, "w+b");
    if (_fp == NULL) {
        if (errorOut != NULL) {
            *errorOut = @"无法创建音频文件";
        }
        return NO;
    }
    shotlet_write_wav_header(_fp, 2, 48000, 16, 1, 0);
    if (ferror(_fp)) {
        fclose(_fp);
        _fp = NULL;
        [[NSFileManager defaultManager] removeItemAtPath:path error:nil];
        if (errorOut != NULL) {
            *errorOut = @"无法写入音频文件头";
        }
        return NO;
    }
    _dataLen = 0;
    return YES;
}

- (void)writePcmStereoBytes:(const uint8_t *)bytes byteLength:(size_t)len {
    if (_fp == NULL || len == 0) {
        return;
    }
    uint64_t room = (uint64_t)UINT32_MAX - _dataLen;
    if (room < 4) {
        return;
    }
    size_t toWrite = (size_t)((uint64_t)len <= room ? len : (size_t)(room & ~((uint64_t)3)));
    if (toWrite == 0) {
        return;
    }
    size_t written = fwrite(bytes, 1, toWrite, _fp);
    _dataLen += (uint64_t)written;
}

- (void)writeSampleBuffer:(CMSampleBufferRef)sampleBuffer {
    if (sampleBuffer == NULL || atomic_load(&_stopped) != 0 || atomic_load(&_paused) != 0) {
        return;
    }
    if (!CMSampleBufferDataIsReady(sampleBuffer)) {
        return;
    }
    CMFormatDescriptionRef format = CMSampleBufferGetFormatDescription(sampleBuffer);
    if (format == NULL) {
        return;
    }
    const AudioStreamBasicDescription *asbd = CMAudioFormatDescriptionGetStreamBasicDescription(format);
    if (asbd == NULL || asbd->mFormatID != kAudioFormatLinearPCM || asbd->mChannelsPerFrame == 0) {
        return;
    }
    CMItemCount framesCount = CMSampleBufferGetNumSamples(sampleBuffer);
    if (framesCount <= 0) {
        return;
    }

    size_t needed = 0;
    OSStatus sizeStatus = CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(
        sampleBuffer, &needed, NULL, 0, NULL, NULL, 0, NULL);
    if (sizeStatus != noErr && needed == 0) {
        return;
    }

    uint8_t stackBuf[512];
    AudioBufferList *abl = NULL;
    uint8_t *heapBuf = NULL;
    if (needed <= sizeof(stackBuf)) {
        abl = (AudioBufferList *)stackBuf;
    } else {
        heapBuf = malloc(needed);
        if (heapBuf == NULL) {
            return;
        }
        abl = (AudioBufferList *)heapBuf;
    }

    CMBlockBufferRef blockBuffer = NULL;
    OSStatus status = CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(
        sampleBuffer,
        NULL,
        abl,
        needed,
        kCFAllocatorDefault,
        kCFAllocatorDefault,
        kCMSampleBufferFlag_AudioBufferList_Assure16ByteAlignment,
        &blockBuffer);
    if (status != noErr || abl->mNumberBuffers == 0) {
        if (blockBuffer != NULL) {
            CFRelease(blockBuffer);
        }
        free(heapBuf);
        return;
    }

    BOOL isFloat = (asbd->mFormatFlags & kAudioFormatFlagIsFloat) != 0;
    BOOL isSignedInt = (asbd->mFormatFlags & kAudioFormatFlagIsSignedInteger) != 0;
    BOOL isNonInterleaved = (asbd->mFormatFlags & kAudioFormatFlagIsNonInterleaved) != 0;
    BOOL isBigEndian = (asbd->mFormatFlags & kAudioFormatFlagIsBigEndian) != 0;
    UInt32 bits = asbd->mBitsPerChannel;
    UInt32 channels = asbd->mChannelsPerFrame;

    if (isBigEndian) {
        if (blockBuffer != NULL) {
            CFRelease(blockBuffer);
        }
        free(heapBuf);
        return;
    }

    size_t frames = (size_t)framesCount;
    if (!isFloat && isSignedInt && bits == 16 && !isNonInterleaved && channels == 2) {
        const AudioBuffer *buf = &abl->mBuffers[0];
        if (buf->mData != NULL && buf->mDataByteSize > 0) {
            size_t maxBytes = frames * 4;
            size_t len = buf->mDataByteSize < maxBytes ? buf->mDataByteSize : maxBytes;
            len &= ~((size_t)3);
            [self writePcmStereoBytes:(const uint8_t *)buf->mData byteLength:len];
        }
    } else {
        size_t outBytes = frames * 4;
        int16_t *pcm = malloc(outBytes);
        if (pcm != NULL) {
            BOOL ok = NO;
            if (!isFloat && isSignedInt && bits == 16) {
                if (isNonInterleaved && abl->mNumberBuffers >= 2) {
                    const int16_t *left = (const int16_t *)abl->mBuffers[0].mData;
                    const int16_t *right = (const int16_t *)abl->mBuffers[1].mData;
                    size_t availL = abl->mBuffers[0].mDataByteSize / sizeof(int16_t);
                    size_t availR = abl->mBuffers[1].mDataByteSize / sizeof(int16_t);
                    size_t n = frames;
                    if (availL < n) n = availL;
                    if (availR < n) n = availR;
                    if (left != NULL && right != NULL && n > 0) {
                        for (size_t i = 0; i < n; i++) {
                            pcm[i * 2] = left[i];
                            pcm[i * 2 + 1] = right[i];
                        }
                        frames = n;
                        ok = YES;
                    }
                } else if (!isNonInterleaved && abl->mBuffers[0].mData != NULL) {
                    const int16_t *src = (const int16_t *)abl->mBuffers[0].mData;
                    size_t availFrames = abl->mBuffers[0].mDataByteSize / (sizeof(int16_t) * channels);
                    size_t n = frames < availFrames ? frames : availFrames;
                    if (n > 0) {
                        for (size_t i = 0; i < n; i++) {
                            int16_t l = src[i * channels];
                            int16_t r = channels >= 2 ? src[i * channels + 1] : l;
                            pcm[i * 2] = l;
                            pcm[i * 2 + 1] = r;
                        }
                        frames = n;
                        ok = YES;
                    }
                }
            } else if (isFloat && bits == 32) {
                if (isNonInterleaved) {
                    if (abl->mNumberBuffers >= 2 && abl->mBuffers[0].mData != NULL && abl->mBuffers[1].mData != NULL) {
                        const float *left = (const float *)abl->mBuffers[0].mData;
                        const float *right = (const float *)abl->mBuffers[1].mData;
                        size_t availL = abl->mBuffers[0].mDataByteSize / sizeof(float);
                        size_t availR = abl->mBuffers[1].mDataByteSize / sizeof(float);
                        size_t n = frames;
                        if (availL < n) n = availL;
                        if (availR < n) n = availR;
                        if (n > 0) {
                            for (size_t i = 0; i < n; i++) {
                                pcm[i * 2] = shotlet_float_to_s16(left[i]);
                                pcm[i * 2 + 1] = shotlet_float_to_s16(right[i]);
                            }
                            frames = n;
                            ok = YES;
                        }
                    } else if (abl->mNumberBuffers == 1 && abl->mBuffers[0].mData != NULL) {
                        const float *mono = (const float *)abl->mBuffers[0].mData;
                        size_t avail = abl->mBuffers[0].mDataByteSize / sizeof(float);
                        size_t n = frames < avail ? frames : avail;
                        if (n > 0) {
                            for (size_t i = 0; i < n; i++) {
                                int16_t sample = shotlet_float_to_s16(mono[i]);
                                pcm[i * 2] = sample;
                                pcm[i * 2 + 1] = sample;
                            }
                            frames = n;
                            ok = YES;
                        }
                    }
                } else if (abl->mBuffers[0].mData != NULL) {
                    const float *src = (const float *)abl->mBuffers[0].mData;
                    size_t availFrames = abl->mBuffers[0].mDataByteSize / (sizeof(float) * channels);
                    size_t n = frames < availFrames ? frames : availFrames;
                    if (n > 0) {
                        for (size_t i = 0; i < n; i++) {
                            float l = src[i * channels];
                            float r = channels >= 2 ? src[i * channels + 1] : l;
                            pcm[i * 2] = shotlet_float_to_s16(l);
                            pcm[i * 2 + 1] = shotlet_float_to_s16(r);
                        }
                        frames = n;
                        ok = YES;
                    }
                }
            }
            if (ok) {
                [self writePcmStereoBytes:(const uint8_t *)pcm byteLength:frames * 4];
            }
            free(pcm);
        }
    }

    if (blockBuffer != NULL) {
        CFRelease(blockBuffer);
    }
    free(heapBuf);
}

- (void)captureOutput:(AVCaptureOutput *)output didOutputSampleBuffer:(CMSampleBufferRef)sampleBuffer fromConnection:(AVCaptureConnection *)connection {
    (void)output;
    (void)connection;
    [self writeSampleBuffer:sampleBuffer];
}

- (BOOL)finishAndReturnError:(NSString **)errorOut {
    atomic_store(&_stopped, 1);

    if (_micSession != nil) {
        [_micSession stopRunning];
        _micSession = nil;
    }

    if (_speakerStream != nil) {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wunguarded-availability-new"
        if (shotlet_is_macos_13_or_newer()) {
            SCStream *stream = (SCStream *)_speakerStream;
            dispatch_semaphore_t sem = dispatch_semaphore_create(0);
            [stream stopCaptureWithCompletionHandler:^(NSError * _Nullable error) {
                (void)error;
                dispatch_semaphore_signal(sem);
            }];
            dispatch_semaphore_wait(sem, dispatch_time(DISPATCH_TIME_NOW, 3 * NSEC_PER_SEC));
        }
#pragma clang diagnostic pop
        _speakerStream = nil;
        _speakerOutput = nil;
    }

    __block uint64_t totalBytes = 0;
    __block BOOL writeFailed = NO;
    dispatch_sync(_writeQueue, ^{
        if (self->_fp != NULL) {
            uint32_t dataLen32 = self->_dataLen > (uint64_t)UINT32_MAX ? UINT32_MAX : (uint32_t)self->_dataLen;
            uint32_t riffLen32 = dataLen32 > UINT32_MAX - 36 ? UINT32_MAX : (36 + dataLen32);
            uint8_t riffBytes[4];
            uint8_t dataBytes[4];
            shotlet_write_le32(riffBytes, riffLen32);
            shotlet_write_le32(dataBytes, dataLen32);
            if (fseek(self->_fp, 4, SEEK_SET) == 0) {
                fwrite(riffBytes, 1, 4, self->_fp);
            }
            if (fseek(self->_fp, 40, SEEK_SET) == 0) {
                fwrite(dataBytes, 1, 4, self->_fp);
            }
            fflush(self->_fp);
            if (ferror(self->_fp)) {
                writeFailed = YES;
            }
            fclose(self->_fp);
            self->_fp = NULL;
            totalBytes = self->_dataLen;
        }
    });

    if (writeFailed) {
        if (errorOut != NULL) {
            *errorOut = @"写入音频文件失败";
        }
        return NO;
    }
    if (totalBytes == 0) {
        if (_wavPath != nil) {
            [[NSFileManager defaultManager] removeItemAtPath:_wavPath error:nil];
        }
        if (errorOut != NULL) {
            *errorOut = @"没有采到声音";
        }
        return NO;
    }
    return YES;
}

@end

static BOOL shotlet_ensure_mic_permission(NSString **errorOut) {
    AVAuthorizationStatus status = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeAudio];
    if (status == AVAuthorizationStatusAuthorized) {
        return YES;
    }
    if (status == AVAuthorizationStatusDenied || status == AVAuthorizationStatusRestricted) {
        if (errorOut != NULL) {
            *errorOut = @"没有麦克风权限，请在系统设置 → 隐私与安全性 → 麦克风 中允许 Shotlet";
        }
        return NO;
    }
    __block BOOL granted = NO;
    dispatch_semaphore_t sem = dispatch_semaphore_create(0);
    [AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio completionHandler:^(BOOL ok) {
        granted = ok;
        dispatch_semaphore_signal(sem);
    }];
    long waitRc = dispatch_semaphore_wait(sem, dispatch_time(DISPATCH_TIME_NOW, 25 * NSEC_PER_SEC));
    if (waitRc != 0) {
        if (errorOut != NULL) {
            *errorOut = @"等待麦克风授权超时";
        }
        return NO;
    }
    if (!granted) {
        if (errorOut != NULL) {
            *errorOut = @"没有麦克风权限，请在系统设置 → 隐私与安全性 → 麦克风 中允许 Shotlet";
        }
        return NO;
    }
    return YES;
}

static BOOL shotlet_start_mic(ShotletAudioRecorder *recorder, NSString **errorOut) {
    if (!shotlet_ensure_mic_permission(errorOut)) {
        return NO;
    }
    AVCaptureDevice *device = [AVCaptureDevice defaultDeviceWithMediaType:AVMediaTypeAudio];
    if (device == nil) {
        if (errorOut != NULL) {
            *errorOut = @"没有找到可用的麦克风";
        }
        return NO;
    }
    NSError *inputError = nil;
    AVCaptureDeviceInput *input = [AVCaptureDeviceInput deviceInputWithDevice:device error:&inputError];
    if (input == nil) {
        if (errorOut != NULL) {
            *errorOut = inputError.localizedDescription.length > 0 ? inputError.localizedDescription : @"无法打开麦克风输入";
        }
        return NO;
    }

    AVCaptureSession *session = [[AVCaptureSession alloc] init];
    if (![session canAddInput:input]) {
        if (errorOut != NULL) {
            *errorOut = @"麦克风输入不可用";
        }
        return NO;
    }
    [session addInput:input];

    AVCaptureAudioDataOutput *output = [[AVCaptureAudioDataOutput alloc] init];
    output.audioSettings = @{
        AVFormatIDKey: @(kAudioFormatLinearPCM),
        AVSampleRateKey: @48000,
        AVNumberOfChannelsKey: @2,
        AVLinearPCMBitDepthKey: @16,
        AVLinearPCMIsFloatKey: @NO,
        AVLinearPCMIsBigEndianKey: @NO,
        AVLinearPCMIsNonInterleaved: @NO,
    };
    if (![session canAddOutput:output]) {
        if (errorOut != NULL) {
            *errorOut = @"麦克风输出不可用";
        }
        return NO;
    }
    [output setSampleBufferDelegate:recorder queue:recorder->_writeQueue];
    [session addOutput:output];
    [session startRunning];
    if (!session.isRunning) {
        if (errorOut != NULL) {
            *errorOut = @"麦克风未能启动";
        }
        return NO;
    }
    recorder->_micSession = session;
    return YES;
}

static BOOL shotlet_start_speaker(ShotletAudioRecorder *recorder, NSString **errorOut) {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wunguarded-availability-new"
    if (shotlet_is_macos_13_or_newer()) {
        __block SCShareableContent *shareable = nil;
        __block NSError *contentError = nil;
        dispatch_semaphore_t contentSem = dispatch_semaphore_create(0);
        [SCShareableContent getShareableContentExcludingDesktopWindows:NO
                                                   onScreenWindowsOnly:NO
                                                     completionHandler:^(SCShareableContent * _Nullable content, NSError * _Nullable error) {
            shareable = content;
            contentError = error;
            dispatch_semaphore_signal(contentSem);
        }];
        if (dispatch_semaphore_wait(contentSem, dispatch_time(DISPATCH_TIME_NOW, 5 * NSEC_PER_SEC)) != 0) {
            if (errorOut != NULL) {
                *errorOut = @"获取系统音频内容超时";
            }
            return NO;
        }
        if (contentError != nil || shareable == nil || shareable.displays.count == 0) {
            if (errorOut != NULL) {
                NSString *detail = contentError.localizedDescription;
                if (detail.length > 0) {
                    *errorOut = [NSString stringWithFormat:@"请在系统设置 → 隐私与安全性 → 录屏与系统录音 中允许 Shotlet（%@）", detail];
                } else {
                    *errorOut = @"请在系统设置 → 隐私与安全性 → 录屏与系统录音 中允许 Shotlet";
                }
            }
            return NO;
        }

        SCDisplay *display = shareable.displays.firstObject;
        SCContentFilter *filter = [[SCContentFilter alloc] initWithDisplay:display excludingWindows:@[]];
        SCStreamConfiguration *config = [[SCStreamConfiguration alloc] init];
        config.capturesAudio = YES;
        config.excludesCurrentProcessAudio = YES;
        config.sampleRate = 48000;
        config.channelCount = 2;
        config.width = 2;
        config.height = 2;
        config.minimumFrameInterval = CMTimeMake(1, 1);

        ShotletSpeakerOutput *output = [[ShotletSpeakerOutput alloc] init];
        output.recorder = recorder;
        SCStream *stream = [[SCStream alloc] initWithFilter:filter configuration:config delegate:output];
        NSError *addError = nil;
        if (![stream addStreamOutput:output type:SCStreamOutputTypeAudio sampleHandlerQueue:recorder->_writeQueue error:&addError]) {
            if (errorOut != NULL) {
                *errorOut = addError.localizedDescription.length > 0 ? addError.localizedDescription : @"无法绑定系统音频输出";
            }
            return NO;
        }
        NSError *screenOutError = nil;
        [stream addStreamOutput:output type:SCStreamOutputTypeScreen sampleHandlerQueue:recorder->_writeQueue error:&screenOutError];

        __block NSError *startError = nil;
        dispatch_semaphore_t startSem = dispatch_semaphore_create(0);
        [stream startCaptureWithCompletionHandler:^(NSError * _Nullable error) {
            startError = error;
            dispatch_semaphore_signal(startSem);
        }];
        if (dispatch_semaphore_wait(startSem, dispatch_time(DISPATCH_TIME_NOW, 5 * NSEC_PER_SEC)) != 0) {
            if (errorOut != NULL) {
                *errorOut = @"启动系统声音采集超时";
            }
            return NO;
        }
        if (startError != nil) {
            if (errorOut != NULL) {
                NSString *detail = startError.localizedDescription;
                *errorOut = detail.length > 0 ? detail : @"无法启动系统声音采集";
            }
            return NO;
        }
        recorder->_speakerOutput = output;
        recorder->_speakerStream = stream;
        return YES;
    } else {
        if (errorOut != NULL) {
            *errorOut = @"系统声音录制需要 macOS 13 或更高版本";
        }
        return NO;
    }
#pragma clang diagnostic pop
}

void *shotlet_audio_start(const char *kind, const char *wav_path, char **error_out) {
    if (error_out != NULL) {
        *error_out = NULL;
    }
    @autoreleasepool {
        if (kind == NULL || wav_path == NULL) {
            shotlet_set_error(error_out, @"无效的音频参数");
            return NULL;
        }
        NSString *kindStr = [NSString stringWithUTF8String:kind];
        NSString *pathStr = [NSString stringWithUTF8String:wav_path];
        if (kindStr == nil || pathStr == nil) {
            shotlet_set_error(error_out, @"无效的音频路径");
            return NULL;
        }

        ShotletAudioRecorder *recorder = [[ShotletAudioRecorder alloc] init];
        NSString *errText = nil;
        if (![recorder openWav:pathStr error:&errText]) {
            shotlet_set_error(error_out, errText);
            return NULL;
        }

        BOOL started = NO;
        if ([kindStr isEqualToString:@"mic"]) {
            started = shotlet_start_mic(recorder, &errText);
        } else if ([kindStr isEqualToString:@"speaker"]) {
            started = shotlet_start_speaker(recorder, &errText);
        } else {
            errText = @"未知的声音来源";
        }

        if (!started) {
            dispatch_sync(recorder->_writeQueue, ^{
                if (recorder->_fp != NULL) {
                    fclose(recorder->_fp);
                    recorder->_fp = NULL;
                }
            });
            [[NSFileManager defaultManager] removeItemAtPath:pathStr error:nil];
            shotlet_set_error(error_out, errText);
            return NULL;
        }

        return (__bridge_retained void *)recorder;
    }
}

void shotlet_audio_set_paused(void *handle, int paused) {
    if (handle == NULL) {
        return;
    }
    ShotletAudioRecorder *recorder = (__bridge ShotletAudioRecorder *)handle;
    atomic_store(&recorder->_paused, paused ? 1 : 0);
}

int shotlet_audio_finish(void *handle, char **error_out) {
    if (error_out != NULL) {
        *error_out = NULL;
    }
    if (handle == NULL) {
        shotlet_set_error(error_out, @"音频句柄无效");
        return -1;
    }
    @autoreleasepool {
        ShotletAudioRecorder *recorder = (__bridge_transfer ShotletAudioRecorder *)handle;
        NSString *errText = nil;
        if (![recorder finishAndReturnError:&errText]) {
            shotlet_set_error(error_out, errText);
            return -1;
        }
        return 0;
    }
}

void shotlet_audio_free_error(char *ptr) {
    free(ptr);
}

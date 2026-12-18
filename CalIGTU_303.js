include("TestIGTU_303.js")
include("DMM6500.js")
include("CalGeneral.js")

// Setup parameters for "DMM6000"
CAL_Iges_PulsePlate 	= 5000000 		// in us
CAL_Iges_TriggerDelay	= 2000000 		// in us

CAL_Ugeth_PulsePlate 	= 2000000 		// in us
CAL_Ugeth_TriggerDelay	= 1000000		// in us

CAL_NPLC = 0.02;

// Counters
cigtu_cntTotal = 0;
cigtu_cntDone = 0;

// Results storage
cigtu = [];
cigtu_set = [];

// Tektronix data
cigtu_sc = [];

// Relative error
cigtu_err = [];

// Summary error
cigtu_err_sum = [];

// Correction
cigtu_corr = [];

// Iterations
cigtu_Iterations = 3;

// HMIU / range parameters
cigtu_HMIU = 0;
cigtu_Res = 1;
cigtu_min = 0;
cigtu_max = 0;
cigtu_Points = 10;

// Calibration types 
cigtu_Cal_Vmes = 0;
cigtu_Cal_Vpotmes = 1;
cigtu_Cal_Vset = 2;
cigtu_Cal_Imes = 3;
cigtu_Cal_Iset = 4;
CalibrationType = cigtu_Cal_Vmes;

// Current Range
cigtu_Cal_Imes_50_500_mA = 1;
cigtu_Cal_Imes_5_50_mA = 2;
cigtu_Cal_Imes_05_5mA = 3;
cigtu_Cal_Imes_50_500mkA = 4;
cigtu_Cal_Imes_2_50mkA = 5;
cigtu_Cal_Imes_200_2000nA = 6;
cigtu_Cal_Imes_20_200nA = 7;
cigtu_Cal_Imes_2_20nA = 8;
CurrentRange = cigtu_Cal_Imes_50_500_mA;

// Voltage Renge
cigtu_Cal_Vpotmes_300_700_mV = 11;
cigtu_Cal_Vpotmes_3_9_V = 12;


function CIGTU_Init(portDevice)
{
	// Init device port
	dev.Disconnect();
	dev.co(portDevice);

	// DMM6500 init
	KEI_Reset();
}
// Калибровка 
function CIGTU_Calibrate(Calibration_Type, Current_Range)
{
	CalibrationType = Calibration_Type;
	CurrentRange = Current_Range;
	CIGTU_ResetA();

	var SavedCoef = CIGTU_ReadCal(CalibrationType, CurrentRange);
	CIGTU_ResetCal(CalibrationType, CurrentRange);

	var CollectOk = 0;
	try
	{
		CollectOk = CIGTU_Collect(cigtu_Iterations, CalibrationType, CurrentRange);
	}
	catch (e)
	{
		CIGTU_RestoreCal(SavedCoef, CalibrationType, CurrentRange);
		throw e;
	}

	if (!CollectOk)
	{
		CIGTU_RestoreCal(SavedCoef, CalibrationType, CurrentRange);
		return;
	}

	CIGTU_Save(CIGTU_NameSwitch(CalibrationType, CurrentRange));

	// Plot relative error distribution
	scattern(cigtu_sc, cigtu_err, "Messure", "Error (in %)", CIGTU_NameSwitch(CalibrationType, CurrentRange));
	sleep(200);
	scattern(cigtu_sc, cigtu_err_sum, "Messure", "Sum Error (in %)", CIGTU_NameSwitch(CalibrationType, CurrentRange));

	// Calculate correction
	cigtu_corr = CGEN_GetCorrection2(CIGTU_NameSwitch(CalibrationType, CurrentRange));
	CIGTU_WriteCal(cigtu_corr, CalibrationType, CurrentRange);

	// Print correction
	CIGTU_PrintCoef(CalibrationType, CurrentRange);
}
//--------------------
// Верификация
function CIGTU_Verify(Calibration_Type, Current_Range)
{
	CalibrationType = Calibration_Type;
	CurrentRange = Current_Range;
	CIGTU_ResetA();
	if (!CIGTU_Collect(cigtu_Iterations, CalibrationType, CurrentRange))
		return;

	CIGTU_Save(CIGTU_NameSwitch(CalibrationType, CurrentRange));

	// Plot relative error distribution
	scattern(cigtu_sc, cigtu_err, "Messure", "Error (in %)", CIGTU_NameSwitch(CalibrationType, CurrentRange));
	sleep(200);
	scattern(cigtu_sc, cigtu_err_sum, "Messure", "Sum Error (in %)", CIGTU_NameSwitch(CalibrationType, CurrentRange));
}
//--------------------
// Сбор данных 
function CIGTU_Collect(IterationsCount, CalibrationType, CurrentRange)
{
	var rangeMin, rangeMax, rangeStp;
	var loadRes = cigtu_Res;

	if (cigtu_HMIU)
	{
		rangeMin = cigtu_min;
		rangeMax = cigtu_max;
		rangeStp = (cigtu_Points > 1) ? ((cigtu_max - cigtu_min) / (cigtu_Points - 1)) : 0;
	}
	else
	{
		// Находим диапазон 
		var Range = CIGTU_GetRange(CalibrationType, CurrentRange);
		rangeMin = Range[0];
		rangeMax = Range[1];
		rangeStp = Range[2];

		// Спрашиваем о корректности подключения к СИ
		if(CalibrationType == cigtu_Cal_Imes || CalibrationType == cigtu_Cal_Iset)
			connector = "white"
		else
			connector = "red"
		print("Connect in " + connector + " connector?")
		print("-----------");
		print("(press 'y' or 'n')")
		do
		{
			key = readkey();
			if (key == "y")
				break;
			else if (key == "n")
				return;
		}
		while (true)

		// Спрашиваем о корректности подключения нагрузки
		print("Enter resistance set to Ohms ?");
		print("-----------");
		loadRes = parseFloat(readline());
		
		if (isNaN(loadRes))
			loadRes = 1;
		cigtu_Res = loadRes;
	}

	var cigtu_Values = CGEN_GetRange(rangeMin, rangeMax, rangeStp);
	
	cigtu_cntTotal = IterationsCount * cigtu_Values.length;
	cigtu_cntDone = 0;
	
	// Конфигурация DMM6500
	
	CIGTU_KEI_Init(CalibrationType);
	
	// Конфигурация и запуск формирования для IGTU
	for (var i = 0; i < IterationsCount; i++)
	{
		for (var j = 0; j < cigtu_Values.length; j++)
		{
			KEI_ClearBuffer();	
			if(CalibrationType == cigtu_Cal_Vmes || CalibrationType == cigtu_Cal_Vpotmes || CalibrationType == cigtu_Cal_Vset) 	
				KEI_SetVoltageDCRange(cigtu_Values[j]);
			else if(CurrentRange == cigtu_Cal_Imes_50_500_mA || CurrentRange == cigtu_Cal_Imes_5_50_mA)	
				KEI_SetCurrentDCRange(cigtu_Values[j]);
			else
				KEI_SetCurrentDCRange(cigtu_Values[j] / loadRes);
			KEI_OPC();
            // :INIT без *WAI; таймаут ожидания ~10 с
            CIGTU_KEI_ActivateTriggerTimeout(10000);
			if (CurrentRange == cigtu_Cal_Imes_50_500_mA || CurrentRange == cigtu_Cal_Imes_5_50_mA)
			{ 
				dev.w(151, CurrentRange);
				dev.wf(128, cigtu_Values[j] * 1e3);
				dev.w(153, CAL_Ugeth_PulsePlate * 1e-3);
				dev.c(100);
			}	
			else if(CurrentRange == cigtu_Cal_Vpotmes_300_700_mV || CurrentRange == cigtu_Cal_Vpotmes_3_9_V)
			{
				dev.w(151, cigtu_Cal_Imes_50_500mkA);
				dev.wf(136, cigtu_Values[j] * 1e3);
				dev.w(153, CAL_Iges_PulsePlate * 1e-3);
				dev.c(102);
			}	
			else 
			{
				dev.w(151, CurrentRange);
				dev.wf(136, cigtu_Values[j] * 1e3);
				dev.w(153, CAL_Iges_PulsePlate * 1e-3);
				dev.c(102);
			}	
			// вывод DMM из ожидания тригера в случае ошибки
            if (!CIGTU_KEI_WaitTriggerTimeout())
            {
                PrintStatus();
                if (dev.r(197) != 1)
                    throw new Error('Finished with problem');
                throw new Error('DMM trigger timeout');
            }
			// Получаем значения
			sleep(100);
			var scdata = CIGTU_KEI_Average();
			
			if(CalibrationType == cigtu_Cal_Vset || CalibrationType == cigtu_Cal_Iset) 
				var igtudata = cigtu_Values[j];
			else if(CalibrationType == cigtu_Cal_Vmes) 	
				var igtudata = dev.rf(231);	
			else if (CalibrationType == cigtu_Cal_Vpotmes)
				var igtudata = dev.rf(232);
			else
				var igtudata = dev.rf(230);


			// setpoint / gtu / DMM6500 data
			cigtu_set.push(cigtu_Values[j]);
			cigtu.push(igtudata);
			cigtu_sc.push(scdata);
			// relative error
			if(CalibrationType == cigtu_Cal_Vset || CalibrationType == cigtu_Cal_Iset)
				var errdata = (scdata - igtudata) / igtudata * 100;
			else
				var errdata = (igtudata - scdata) / scdata * 100;
			
			cigtu_err.push(errdata.toFixed(4));

			// Summary error
			if(CalibrationType == cigtu_Cal_Vmes || CalibrationType == cigtu_Cal_Vpotmes || CalibrationType == cigtu_Cal_Vset)
				var E0 = KEI_V_Err(cigtu_Values[j]);
			else
				var E0 = KEI_I_Err(cigtu_Values[j]);
			var err_sumdata = Math.sign_ma(errdata) * (Math.abs(errdata) + E0);
			cigtu_err_sum.push(err_sumdata);
				
			print("Set:     " + cigtu_Values[j]);
			print("IGTU:    " + igtudata.toExponential(4));
			print("DMM6500: " + scdata.toExponential(4));
			print("Err, %:  " + errdata.toFixed(3));
			
			cigtu_cntDone++;
			print("-- result " + cigtu_cntDone + " of " + cigtu_cntTotal + " --");
			
			sleep(100);
			dev.w(151, 0);
			if (anykey()) return 0;
		}
			
		if (anykey()) return 0;
	}
		
	return 1;
}
//--------------------
// Усреднение измерения на DMM с середины импульса
function CIGTU_KEI_Average()
{
	var FloatArray = KEI_ReadArray();
	var TrapezeArray = FloatArray.concat(FloatArray.splice(0, 0));
	var StartNumber = Math.round(TrapezeArray.length / 2);
	var EndNumber = TrapezeArray.length - 1;
	var TrapezeLevel = 0;
	
	for (var j = StartNumber; j <= EndNumber; j++)
	{
		TrapezeLevel = TrapezeLevel + TrapezeArray[j];
	}
	TrapezeLevel = (TrapezeLevel / (EndNumber - StartNumber + 1));

	return TrapezeLevel;
}
//--------------------
// 
function CIGTU_ResetA()
{
// Results storage
cigtu = [];
cigtu_set = [];

// Tektronix data
cigtu_sc = [];

// Relative error
cigtu_err = [];

// Summary error
cigtu_err_sum = [];

// Correction
cigtu_corr = [];
}
//--------------------
//
function CIGTU_GetRange(CalibrationType, Range)
{
	switch(CalibrationType)
	{
		case cigtu_Cal_Vmes:
			return [2, 30, 2];							// [min, max, step] in V

		case cigtu_Cal_Vpotmes:
			switch(Range)
			{
				case cigtu_Cal_Vpotmes_300_700_mV:
					return [0.3, 0.7, 0.05];			// [min, max, step] in V
				case cigtu_Cal_Vpotmes_3_9_V:
					return [3, 9, 0.5];					// [min, max, step] in V
			}		

		case cigtu_Cal_Vset:
			return [2, 30, 2];							// [min, max, step] in V
			
		case cigtu_Cal_Imes:
			switch(Range)
			{
				case cigtu_Cal_Imes_50_500_mA:
					return [0.05, 0.5, 0.05];			// [min, max, step] in A 20 Om
				case cigtu_Cal_Imes_5_50_mA:
					return [0.005, 0.05, 0.01];			// [min, max, step] in A 200 Om
				case cigtu_Cal_Imes_05_5mA:
					return [3, 27, 2];					// [min, max, step] in V 5.47 kOm
				case cigtu_Cal_Imes_50_500mkA:
					return [2.5, 25, 2];				// [min, max, step] in V 49.8 kOm
				case cigtu_Cal_Imes_2_50mkA:
					return [1.1, 28.15, 2];				// [min, max, step] in V 563 kOm
				case cigtu_Cal_Imes_200_2000nA:
					return [2, 19.9, 2];				// [min, max, step] in V 9.95 MOm
				case cigtu_Cal_Imes_20_200nA:
					return [2, 20, 2];					// [min, max, step]	in V 110 MOm
				case cigtu_Cal_Imes_2_20nA:
					return [5.5, 20, 1];				// [min, max, step]	in V 1 GOm
				default:
					return [];
			}

		case cigtu_Cal_Iset:
			switch(Range)
			{
				case cigtu_Cal_Imes_50_500_mA:
					return [0.05, 0.5, 0.05];			// [min, max, step] in A 20 Om
				case cigtu_Cal_Imes_5_50_mA:
					return [0.005, 0.05, 0.01];			// [min, max, step] in A 200 Om
				default:
					return [];
			}
	}
	
	return [];
}
//--------------------
//
function CIGTU_GetCoefReg(CalibrationType, CurrentRange)
{
	switch(CalibrationType)
	{
		case cigtu_Cal_Vmes:
			return [[1, 2, 3]];			// [P2, P1, P0]
			
		case cigtu_Cal_Vpotmes:
			return [[6, 7, 8]];			// [P2, P1, P0]
			
		case cigtu_Cal_Vset:
			return [[61, 62, 63]];		// [P2, P1, P0]
			
		case cigtu_Cal_Imes:
			switch(CurrentRange)
			{
				case cigtu_Cal_Imes_50_500_mA:
					return [[11, 12, 13]];	// [P2, P1, P0]
				case cigtu_Cal_Imes_5_50_mA:
					return [[17, 18, 19]];	// [P2, P1, P0]
				case cigtu_Cal_Imes_05_5mA:
					return [[23, 24, 25]];	// [P2, P1, P0]
				case cigtu_Cal_Imes_50_500mkA:
					return [[29, 30, 31]];	// [P2, P1, P0]
				case cigtu_Cal_Imes_2_50mkA:
					return [[35, 36, 37]];	// [P2, P1, P0]	
				case cigtu_Cal_Imes_200_2000nA:
					return [[41, 42, 43]];	// [P2, P1, P0]
				case cigtu_Cal_Imes_20_200nA:
					return [[47, 48, 49]];	// [P2, P1, P0]	
				case cigtu_Cal_Imes_2_20nA:
					return [[53, 54, 55]];	// [P2, P1, P0]		
				default:
					return [[11, 12, 13]];	// [P2, P1, P0]
			}
	}
	
	return [];
}
//--------------------
//
function CIGTU_SetCoef(Reg, Data)
{
	dev.wf(Reg[0], Data[0]);
	dev.wf(Reg[1], Data[1]);
	dev.wf(Reg[2], Data[2]);
}
//--------------------
//
function CIGTU_ReadCal(CalibrationType, CurrentRange)
{
	var RegList = CIGTU_GetCoefReg(CalibrationType, CurrentRange);
	var Result = [];

	for (var i = 0; i < RegList.length; i++)
		Result.push([dev.rf(RegList[i][0]), dev.rf(RegList[i][1]), dev.rf(RegList[i][2])]);

	return Result;
}
//--------------------
//
function CIGTU_RestoreCal(SavedData, CalibrationType, CurrentRange)
{
	var RegList = CIGTU_GetCoefReg(CalibrationType, CurrentRange);

	for (var i = 0; i < RegList.length; i++)
		CIGTU_SetCoef(RegList[i], SavedData[i]);
}
//--------------------
//
function CIGTU_ResetCal(CalibrationType, CurrentRange)
{
	var RegList = CIGTU_GetCoefReg(CalibrationType, CurrentRange);
	var Data = [0, 1, 0];
	
	for (var i = 0; i < RegList.length; i++)
		CIGTU_SetCoef(RegList[i], Data);
}
//--------------------
//
function CIGTU_PrintCoef(CalibrationType, CurrentRange)
{
	var RegList = CIGTU_GetCoefReg(CalibrationType, CurrentRange);
	
	for (var i = 0; i < RegList.length; i++)
	{
		print("P2 (reg " + RegList[i][0] + "): " + dev.rf(RegList[i][0]));
		print("P1 (reg " + RegList[i][1] + "): " + dev.rf(RegList[i][1]));
		print("P0 (reg " + RegList[i][2] + "): " + dev.rf(RegList[i][2]));
	}
}
//--------------------
//
function CIGTU_Save(Name)
{
	CGEN_SaveArrays(Name, cigtu, cigtu_sc, cigtu_err, cigtu_err_sum);
}
//--------------------
//
function CIGTU_WriteCal(Data, CalibrationType, CurrentRange)
{
	var RegList = CIGTU_GetCoefReg(CalibrationType, CurrentRange);
	
	for (var i = 0; i < RegList.length; i++)
		CIGTU_SetCoef(RegList[i], Data);
}
//--------------------
//
function CIGTU_KEI_Init(CalibrationType)
{
	if(CalibrationType == cigtu_Cal_Vmes || CalibrationType == cigtu_Cal_Vpotmes || CalibrationType == cigtu_Cal_Vset) 	
	{
		KEI_ConfigVoltageDC(CAL_NPLC, 'OFF');
		KEI_FilterConfig('VOLT' , 1, 'MOV', 10);
	}
	else
	{
		KEI_ConfigCurrentDC(CAL_NPLC, "ON");
		KEI_FilterConfig('CURR' , 1, 'MOV', 100);	
	}

	if(CurrentRange == cigtu_Cal_Imes_50_500_mA || CurrentRange == cigtu_Cal_Imes_5_50_mA)
	{
		KEI_MakeTestBufferVoltageDC(CAL_NPLC, (CAL_Ugeth_PulsePlate * 0.6 - CAL_Ugeth_TriggerDelay));
		KEI_ConfigExtTrigger(CAL_Ugeth_TriggerDelay * 1e-6);
	}
	else
	{
		KEI_MakeTestBufferVoltageDC(CAL_NPLC, (CAL_Iges_PulsePlate * 0.6 - CAL_Iges_TriggerDelay));
		KEI_ConfigExtTrigger(CAL_Iges_TriggerDelay * 1e-6);
	}
}
//--------------------

// Запуск триггера DMM без *WAI в отличие от KEI_ActivateTrigger
function CIGTU_KEI_ActivateTriggerTimeout(Timeout_ms)
{
    if (typeof Timeout_ms == "undefined")
        Timeout_ms = 10000;
    cigtu_kei_TrigTimeoutMs = Timeout_ms;
    tmc.w(':INIT');
}
//--------------------

function CIGTU_KEI_WaitTriggerTimeout()
{
    var Timeout_ms = 10000;
    if (typeof cigtu_kei_TrigTimeoutMs != "undefined")
        Timeout_ms = cigtu_kei_TrigTimeoutMs;
    var elapsed = 0;
    while (elapsed < Timeout_ms)
    {
        if (dev.r(192) == 3)
        {
            // Фолт блока — синхро могло не прийти, снимаем DMM с WAIT
            if (dev.r(197) != 1)
            {
                tmc.w(":ABOR");
                return 0;
            }
            var n = parseInt(tmc.q(':TRACe:ACTual? "TestBuffer"'), 10);
            if (n >= BufferLength)
                return 1;
        }
        sleep(100);
        elapsed += 100;
    }
    tmc.w(":ABOR");
    print("DMM trigger timeout (" + (Timeout_ms / 1000) + " s), sent :ABOR");
    return 0;
}
//--------------------
//
function CIGTU_NameSwitch(CalibrationType, CurrentRange) 
{
	switch(CalibrationType)
	{
		case cigtu_Cal_Vmes:
			return "cigtu_Cal_Vmes";
			
		case cigtu_Cal_Vpotmes:
			return "cigtu_Cal_Vpotmes";			
			
		case cigtu_Cal_Vset:
			return "cigtu_Cal_Vset";	
			
		case cigtu_Cal_Imes:
			switch(CurrentRange)
			{
				case cigtu_Cal_Imes_50_500_mA:
					return "cigtu_Cal_Imes_50_500_mA" 
				case cigtu_Cal_Imes_5_50_mA:
					return "cigtu_Cal_Imes_5_50_mA"
				case cigtu_Cal_Imes_05_5mA:
					return "cigtu_Cal_Imes_0.5_5mA"
				case cigtu_Cal_Imes_50_500mkA:
					return "cigtu_Cal_Imes_50_500mkA"
				case cigtu_Cal_Imes_2_50mkA:
					return "cigtu_Cal_Imes_2_50mkA"	
				case cigtu_Cal_Imes_200_2000nA:
					return "cigtu_Cal_Imes_200_2000nA"
				case cigtu_Cal_Imes_20_200nA:
					return "cigtu_Cal_Imes_20_200nA"
				case cigtu_Cal_Imes_2_20nA:
					return "cigtu_Cal_Imes_2_20nA"	
				default:
					return 0
			}
			
		case cigtu_Cal_Iset:
			switch(CurrentRange)
			{
				case cigtu_Cal_Imes_50_500_mA:
					return "cigtu_Cal_Imes_50_500_mA" 
				case cigtu_Cal_Imes_5_50_mA:
					return "cigtu_Cal_Imes_5_50_mA"
				default:
					return 0
			}
	}
	
	return 0;
}

// HMIU calibration
function Measuring_Filter()
{
	allowedMeasuring = "DMM6000";
	return allowedMeasuring;
}

function CIGTU_Initialize()
{
	KEI_Reset();
}

function CIGTU_ApplyHMIUArgs(calType, rangeId, rangeMin, rangeMax, count, verificationCount, resistance)
{
	cigtu_HMIU = 1;
	CalibrationType = calType;
	CurrentRange = rangeId;
	cigtu_min = rangeMin;
	cigtu_max = rangeMax;
	cigtu_Points = count;
	cigtu_Iterations = verificationCount;
	cigtu_Res = resistance;
	CIGTU_Initialize();
}
// Задать данные верификации - 12, 2, 30, 15, сколько итераций?, размер сопротивления
function CIGTU_VerifyVmes(rangeId, rangeMin, rangeMax, count, verificationCount, resistance, addedResistance)
{
	CIGTU_ApplyHMIUArgs(cigtu_Cal_Vmes, rangeId, rangeMin, rangeMax, count, verificationCount, resistance);
	try
	{
		CIGTU_Verify(cigtu_Cal_Vmes, rangeId);
		return [cigtu_set, cigtu, cigtu_sc, cigtu_err];
	}
	finally
	{
		cigtu_HMIU = 0;
	}
}
// Задать данные калибровки - 12, 2, 30, 15, сколько итераций?, размер сопротивления
function CIGTU_CalibrateVmes(rangeId, rangeMin, rangeMax, count, verificationCount, resistance, addedResistance)
{
	CIGTU_ApplyHMIUArgs(cigtu_Cal_Vmes, rangeId, rangeMin, rangeMax, count, verificationCount, resistance);
	try
	{
		CIGTU_Calibrate(cigtu_Cal_Vmes, rangeId);
		return [cigtu_set, cigtu, cigtu_sc, cigtu_err];
	}
	finally
	{
		cigtu_HMIU = 0;
	}
}
// Задать данные верификации - какой диапазон (0.3-0.7(11) или 3-9(12), 3, 9, 13, сколько итераций?, размер сопротивления
function CIGTU_VerifyVpotmes(rangeId, rangeMin, rangeMax, count, verificationCount, resistance, addedResistance)
{
	CIGTU_ApplyHMIUArgs(cigtu_Cal_Vpotmes, rangeId, rangeMin, rangeMax, count, verificationCount, resistance);
	try
	{
		CIGTU_Verify(cigtu_Cal_Vpotmes, rangeId);
		return [cigtu_set, cigtu, cigtu_sc, cigtu_err];
	}
	finally
	{
		cigtu_HMIU = 0;
	}
}
// Задать данные калибровки - какой диапазон (0.3-0.7(11) или 3-9(12), 3, 9, 13, сколько итераций?, размер сопротивления
function CIGTU_CalibrateVpotmes(rangeId, rangeMin, rangeMax, count, verificationCount, resistance, addedResistance)
{
	CIGTU_ApplyHMIUArgs(cigtu_Cal_Vpotmes, rangeId, rangeMin, rangeMax, count, verificationCount, resistance);
	try
	{
		CIGTU_Calibrate(cigtu_Cal_Vpotmes, rangeId);
		return [cigtu_set, cigtu, cigtu_sc, cigtu_err];
	}
	finally
	{
		cigtu_HMIU = 0;
	}
}
// Задать данные верификации - 12, 2, 30, 15, сколько итераций?, размер сопротивления
function CIGTU_VerifyVset(rangeId, rangeMin, rangeMax, count, verificationCount, resistance, addedResistance)
{
	CIGTU_ApplyHMIUArgs(cigtu_Cal_Vset, rangeId, rangeMin, rangeMax, count, verificationCount, resistance);
	try
	{
		CIGTU_Verify(cigtu_Cal_Vset, rangeId);
		return [cigtu_set, cigtu, cigtu_sc, cigtu_err];
	}
	finally
	{
		cigtu_HMIU = 0;
	}
}
// Задать данные калибровки - 12, 2, 30, 15, сколько итераций?, размер сопротивления
function CIGTU_CalibrateVset(rangeId, rangeMin, rangeMax, count, verificationCount, resistance, addedResistance)
{
	CIGTU_ApplyHMIUArgs(cigtu_Cal_Vset, rangeId, rangeMin, rangeMax, count, verificationCount, resistance);
	try
	{
		CIGTU_Calibrate(cigtu_Cal_Vset, rangeId);
		return [cigtu_set, cigtu, cigtu_sc, cigtu_err];
	}
	finally
	{
		cigtu_HMIU = 0;
	}
}
// Задать данные верификации - диапазон тока, минимум диапазона, максимум диапазона, шаг, сколько итераций?, размер сопротивления
/*
case cigtu_Cal_Imes_50_500_mA:
	return [0.05, 0.5, 0.05];			// [min, max, step] in A 20 Om
case cigtu_Cal_Imes_5_50_mA:
	return [0.005, 0.05, 0.01];			// [min, max, step] in A 200 Om
case cigtu_Cal_Imes_05_5mA:
	return [3, 27, 2];					// [min, max, step] in V 5.47 kOm
case cigtu_Cal_Imes_50_500mkA:
	return [2.5, 25, 2];				// [min, max, step] in V 49.8 kOm
case cigtu_Cal_Imes_2_50mkA:
	return [1.1, 28.15, 2];				// [min, max, step] in V 563 kOm
ase cigtu_Cal_Imes_200_2000nA:
	return [2, 19.9, 2];				// [min, max, step] in V 9.95 MOm
case cigtu_Cal_Imes_20_200nA:
	return [2, 20, 2];					// [min, max, step]	in V 110 MOm
case cigtu_Cal_Imes_2_20nA:
	return [5.5, 20, 1];				// [min, max, step]	in V 1 GOm
					*/
function CIGTU_VerifyImes(rangeId, rangeMin, rangeMax, count, verificationCount, resistance, addedResistance)
{
	CIGTU_ApplyHMIUArgs(cigtu_Cal_Imes, rangeId, rangeMin, rangeMax, count, verificationCount, resistance);
	try
	{
		CIGTU_Verify(cigtu_Cal_Imes, rangeId);
		return [cigtu_set, cigtu, cigtu_sc, cigtu_err];
	}
	finally
	{
		cigtu_HMIU = 0;
	}
}

function CIGTU_CalibrateImes(rangeId, rangeMin, rangeMax, count, verificationCount, resistance, addedResistance)
{
	CIGTU_ApplyHMIUArgs(cigtu_Cal_Imes, rangeId, rangeMin, rangeMax, count, verificationCount, resistance);
	try
	{
		CIGTU_Calibrate(cigtu_Cal_Imes, rangeId);
		return [cigtu_set, cigtu, cigtu_sc, cigtu_err];
	}
	finally
	{
		cigtu_HMIU = 0;
	}
}
